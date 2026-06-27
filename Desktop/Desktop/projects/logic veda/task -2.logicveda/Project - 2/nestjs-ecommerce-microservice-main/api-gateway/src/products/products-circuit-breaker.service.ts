import { Injectable, Inject, Logger } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { timeout } from 'rxjs/operators';
import * as CircuitBreaker from 'opossum';

@Injectable()
export class ProductsCircuitBreaker {
  private readonly logger = new Logger(ProductsCircuitBreaker.name);
  private breaker: CircuitBreaker;

  constructor(
    @Inject('PRODUCTS_MICROSERVICE')
    private readonly productsMicroservice: ClientProxy,
  ) {
    const options = {
      timeout: 3000, // Timeout request after 3s to trigger failure
      errorThresholdPercentage: 50, // Trip breaker if 50% of requests fail
      resetTimeout: 10000, // Wait 10s before transitioning to half-open state
    };

    // Instantiate Circuit Breaker wrapping the RPC call
    this.breaker = new CircuitBreaker(this.executeRpc.bind(this), options);

    // Setup fallback response when breaker is OPEN or fails
    this.breaker.fallback((error: any) => {
      this.logger.warn(`Circuit Breaker ACTIVE: Serving fallback data due to: ${error?.message || error}`);
      return {
        success: false,
        data: {
          data: [],
          total: 0,
          page: 0,
          limit: 10
        },
        message: 'Products catalog service is temporarily unavailable. Serving empty cached fallback.',
      };
    });

    // Logging events for state changes
    this.breaker.on('open', () => this.logger.error('Circuit Breaker status: OPENED'));
    this.breaker.on('halfOpen', () => this.logger.log('Circuit Breaker status: HALF-OPEN'));
    this.breaker.on('close', () => this.logger.log('Circuit Breaker status: CLOSED (Service recovered)'));
  }

  private async executeRpc(args: { cmd: any; payload: any }): Promise<any> {
    const pattern = typeof args.cmd === 'string' ? { cmd: args.cmd } : args.cmd;
    return firstValueFrom(
      this.productsMicroservice.send(pattern, args.payload).pipe(timeout(4000)),
    );
  }

  async fire(cmd: any, payload: any): Promise<any> {
    return this.breaker.fire({ cmd, payload });
  }
}
