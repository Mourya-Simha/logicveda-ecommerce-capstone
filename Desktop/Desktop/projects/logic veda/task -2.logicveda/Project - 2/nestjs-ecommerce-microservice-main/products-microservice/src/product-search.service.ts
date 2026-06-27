import { Client } from '@elastic/elasticsearch';
import { ConfigService } from '@nestjs/config';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Product } from './entities/product.entity';

// ─── F-06: Elasticsearch Product Index Document ───────────────────────────────
// Describes the shape of a document stored in the 'products' ES index.
export interface ProductDocument {
  id: number;
  name: string;
  description: string;
  price: number;
  stock: number;
  isActive: boolean;
  createdAt: Date;
}

export const PRODUCTS_INDEX = 'products';

// ─── F-06: ProductSearchService ───────────────────────────────────────────────
// Wraps the @elastic/elasticsearch client. Responsible for:
//   1. Creating the index with explicit mapping on startup (onModuleInit)
//   2. Indexing a product document when a product is created or updated
//   3. Executing full-text search queries across name + description fields
@Injectable()
export class ProductSearchService implements OnModuleInit {
  private readonly logger = new Logger(ProductSearchService.name);
  private readonly esClient: Client;

  constructor(private readonly configService: ConfigService) {
    // Read ES URL from env — defaults to http://elasticsearch:9200 inside Docker
    const esUrl =
      this.configService.get<string>('ELASTICSEARCH_URL') ||
      'http://elasticsearch:9200';

    this.esClient = new Client({ node: esUrl });
  }

  // ─── Create index + mapping on startup ─────────────────────────────────────
  // Idempotent: uses ignore: [400] so it is safe to call on every boot.
  // If the index already exists (400 resource_already_exists_exception), it's skipped.
  async onModuleInit() {
    try {
      await this.esClient.indices.create(
        {
          index: PRODUCTS_INDEX,
          mappings: {
            properties: {
              id: { type: 'integer' },
              name: {
                type: 'text',
                // analyzer: 'standard' — supports partial word matching
                analyzer: 'standard',
                // also keep a keyword sub-field for exact/sort
                fields: { keyword: { type: 'keyword' } },
              },
              description: { type: 'text', analyzer: 'standard' },
              price: { type: 'float' },
              stock: { type: 'integer' },
              isActive: { type: 'boolean' },
              createdAt: { type: 'date' },
            },
          },
        },
        // 400 = index already exists — not an error
        { ignore: [400] },
      );
      this.logger.log(
        `[F-06] Elasticsearch index '${PRODUCTS_INDEX}' ready`,
      );
    } catch (err) {
      this.logger.error(
        `[F-06] Failed to create ES index: ${err.message}`,
      );
    }
  }

  // ─── Index (upsert) a product document ─────────────────────────────────────
  // Uses the Postgres id as the ES document _id for idempotent upserts.
  // Called after every create() and update() in AppService.
  async indexProduct(product: Product): Promise<void> {
    const doc: ProductDocument = {
      id: product.id,
      name: product.name,
      description: product.description,
      price: Number(product.price),
      stock: product.stock,
      isActive: product.isActive,
      createdAt: product.createdAt,
    };

    await this.esClient.index({
      index: PRODUCTS_INDEX,
      id: String(product.id),
      document: doc,
    });

    this.logger.log(
      `[F-06] Indexed product id=${product.id} ("${product.name}")`,
    );
  }

  // ─── Full-text search ───────────────────────────────────────────────────────
  // Uses a multi_match query across name + description with:
  //   • type: 'best_fields' — boosts the field with the highest score
  //   • fuzziness: 'AUTO'   — handles typos (e.g. "lptop" → "laptop")
  //   • isActive: true filter — only return active products
  async search(
    query: string,
    page = 0,
    limit = 10,
  ): Promise<{ data: ProductDocument[]; total: number; page: number; limit: number }> {
    const from = page * limit;

    const result = await this.esClient.search<ProductDocument>({
      index: PRODUCTS_INDEX,
      from,
      size: limit,
      query: {
        bool: {
          must: [
            {
              multi_match: {
                query,
                fields: ['name^2', 'description'],   // name boosted 2×
                type: 'best_fields',
                fuzziness: 'AUTO',
              },
            },
          ],
          filter: [{ term: { isActive: true } }],
        },
      },
    });

    const hits = result.hits.hits;
    const total =
      typeof result.hits.total === 'number'
        ? result.hits.total
        : (result.hits.total as any)?.value ?? 0;

    return {
      data: hits.map((h) => h._source as ProductDocument),
      total,
      page,
      limit,
    };
  }

  // ─── Remove a product from the index ───────────────────────────────────────
  async removeProduct(id: number): Promise<void> {
    try {
      await this.esClient.delete({
        index: PRODUCTS_INDEX,
        id: String(id),
      });
      this.logger.log(`[F-06] Removed product id=${id} from ES index`);
    } catch (err) {
      // 404 = document didn't exist — not a failure worth bubbling
      if (err?.statusCode !== 404) {
        this.logger.error(`[F-06] Failed to remove product ${id}: ${err.message}`);
      }
    }
  }
}
