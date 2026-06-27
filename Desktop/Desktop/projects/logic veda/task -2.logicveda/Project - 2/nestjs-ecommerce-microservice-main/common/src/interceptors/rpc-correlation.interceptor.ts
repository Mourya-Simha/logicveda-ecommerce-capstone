import { Injectable, NestInterceptor, ExecutionContext, CallHandler, Logger } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class RpcCorrelationInterceptor implements NestInterceptor {
  private readonly logger = new Logger('RPC');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const rpcContext = context.switchToRpc();
    const data = rpcContext.getData();
    
    // Extract correlationId passed inside TCP/Kafka message payload
    const correlationId = data?.correlationId || data?.value?.correlationId || 'N/A';
    const handlerName = context.getHandler().name;
    const startTime = Date.now();

    this.logger.log(`[CID: ${correlationId}] Incoming RPC Message to handler: ${handlerName}`);

    return next.handle().pipe(
      tap({
        next: () => {
          this.logger.log(`[CID: ${correlationId}] RPC handler ${handlerName} successfully executed in ${Date.now() - startTime}ms`);
        },
        error: (err) => {
          this.logger.error(`[CID: ${correlationId}] RPC handler ${handlerName} crashed: ${err?.message || err}`);
        }
      })
    );
  }
}
