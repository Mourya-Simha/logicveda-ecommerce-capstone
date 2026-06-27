import { Inject, Injectable, Scope } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { ProductPatterns, CreateProductDto, CORRELATION_ID_HEADER } from '@my/common';
import { PaginatedResponse } from 'src/common/types/PaginatedResponse';
import { REQUEST } from '@nestjs/core';
import { Request } from 'express';
import { ProductsCircuitBreaker } from './products-circuit-breaker.service';
import { firstValueFrom } from 'rxjs';

@Injectable({ scope: Scope.REQUEST })
export class ProductsService {
  constructor(
    @Inject('PRODUCTS_MICROSERVICE')
    private readonly productsMicroservice: ClientProxy,
    private readonly circuitBreaker: ProductsCircuitBreaker,
    @Inject(REQUEST) private readonly request: Request,
  ) {}

  private getCorrelationId(): string | undefined {
    return this.request?.headers?.[CORRELATION_ID_HEADER] as string;
  }

  create(createProductDto: CreateProductDto) {
    return this.productsMicroservice.send(
      { cmd: ProductPatterns.Create },
      createProductDto,
    );
  }

  async getProducts({
    page,
    limit,
    sort,
    order,
  }): Promise<PaginatedResponse<[]>> {
    return this.circuitBreaker.fire(
      ProductPatterns.FindAll,
      { page, limit, sort, order, correlationId: this.getCorrelationId() },
    );
  }

  async getProduct(id: number) {
    return this.circuitBreaker.fire(
      ProductPatterns.FindOne,
      { id, correlationId: this.getCorrelationId() },
    );
  }

  async createProduct(productDto: CreateProductDto) {
    return firstValueFrom(
      this.productsMicroservice.send(
        { cmd: ProductPatterns.Create },
        productDto,
      ),
    );
  }

  async updateProduct(id: number, product: CreateProductDto) {
    return firstValueFrom(
      this.productsMicroservice.send(
        { cmd: ProductPatterns.Update },
        { id, product, correlationId: this.getCorrelationId() },
      ),
    );
  }

  async deleteProduct(id: number) {
    return firstValueFrom(
      this.productsMicroservice.send(
        { cmd: ProductPatterns.Delete },
        { id, correlationId: this.getCorrelationId() },
      ),
    );
  }

  // ─── F-06: Elasticsearch search ──────────────────────────────────────────
  // Proxies the query to products-microservice which executes ES multi_match.
  async searchProducts(query: string, page = 0, limit = 10) {
    return this.circuitBreaker.fire(
      ProductPatterns.Search,
      { query, page, limit, correlationId: this.getCorrelationId() },
    );
  }
}

