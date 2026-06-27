import { Cache } from 'cache-manager';
import { In, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { Product } from './entities/product.entity';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { PaginatedResponse, CreateProductDto } from '@my/common';
import { ProductSearchService } from './product-search.service';

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    @Inject(CACHE_MANAGER) private cacheManager: Cache,

    // ─── F-06: Elasticsearch service injected ──────────────────────────────
    private readonly productSearchService: ProductSearchService,
  ) {}

  async findAll({
    page,
    limit,
    sort,
    order,
  }): Promise<PaginatedResponse<Product[]>> {
    const offset = page * limit;
    const total = await this.productRepository.count();

    const data = await this.productRepository
      .createQueryBuilder('user')
      .orderBy(`user.${sort}`, order.toUpperCase() as 'ASC' | 'DESC')
      .skip(offset)
      .take(limit)
      .getMany();

    return { data, total, page, limit };
  }

  async findMany(ids: number[]): Promise<Product[]> {
    return await this.productRepository.find({
      where: { id: In(ids) },
    });
  }

  async findOne(id: number): Promise<Product | undefined> {
    const cacheKey = `product_${id}`;
    const cachedProduct = await this.cacheManager.get(cacheKey);
    if (cachedProduct) return cachedProduct as Product;

    const product = await this.productRepository.findOne({ where: { id } });
    if (!product)
      throw new RpcException({
        code: 404,
        message: `Product with id ${id} not found`,
      });

    await this.cacheManager.set(cacheKey, product);
    return product;
  }

  // ─── F-06: Index product in Elasticsearch after creation ─────────────────
  async create(product: CreateProductDto): Promise<Product> {
    const newProduct = this.productRepository.create(product);
    const saved = await this.productRepository.save(newProduct);

    const cacheKey = `product_${saved.id}`;
    await this.cacheManager.set(cacheKey, saved);

    // Fire-and-forget: ES indexing failure should not fail the TCP response
    this.productSearchService.indexProduct(saved).catch((err) =>
      this.logger.error(`[F-06] ES index failed for product ${saved.id}: ${err.message}`),
    );

    return saved;
  }

  // ─── F-06: Re-index updated product in Elasticsearch ─────────────────────
  async update(id: number, product: CreateProductDto) {
    const existingProduct = await this.productRepository.findOne({
      where: { id },
    });
    if (!existingProduct)
      throw new RpcException({
        code: 404,
        message: `Product with id ${id} not found`,
      });

    const updatedProduct: Product = {
      ...existingProduct,
      ...Object.fromEntries(
        Object.entries(product).filter(([_, value]) => value !== undefined),
      ),
    };

    const saved = await this.productRepository.save(updatedProduct);

    const cacheKey = `product_${id}`;
    await this.cacheManager.set(cacheKey, saved);

    // Re-index updated document
    this.productSearchService.indexProduct(saved).catch((err) =>
      this.logger.error(`[F-06] ES re-index failed for product ${id}: ${err.message}`),
    );

    return saved;
  }

  // ─── F-06: Remove product from ES index on deletion ──────────────────────
  async delete(id: number) {
    const existingProduct = await this.productRepository.findOne({ where: { id } });
    if (!existingProduct)
      throw new RpcException({
        code: 404,
        message: `Product with id ${id} not found`,
      });

    const cacheKey = `product_${id}`;
    await this.cacheManager.del(cacheKey);
    await this.productRepository.delete(id);

    this.productSearchService.removeProduct(id).catch((err) =>
      this.logger.error(`[F-06] ES remove failed for product ${id}: ${err.message}`),
    );

    return existingProduct;
  }

  async decreaseStock(id: number, quantity: number) {
    const product = await this.productRepository.findOne({ where: { id } });
    if (!product)
      throw new RpcException({
        code: 404,
        message: `Product with id ${id} not found`,
      });

    product.stock -= quantity;
    return await this.productRepository.save(product);
  }

  // ─── F-06: Elasticsearch full-text search ────────────────────────────────
  // Returns a paginated list of products matching the keyword in name/description.
  async search(query: string, page = 0, limit = 10) {
    return this.productSearchService.search(query, page, limit);
  }
}
