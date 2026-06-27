import { Injectable, NestInterceptor, ExecutionContext, CallHandler, Logger } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { CORRELATION_ID_HEADER } from '@my/common';

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const correlationId = request.headers[CORRELATION_ID_HEADER] || 'N/A';
    const { method, url } = request;
    const startTime = Date.now();

    this.logger.log(`[CID: ${correlationId}] Incoming ${method} ${url}`);

    return next.handle().pipe(
      tap({
        next: () => {
          const status = context.switchToHttp().getResponse().statusCode;
          this.logger.log(
            `[CID: ${correlationId}] Outgoing response ${method} ${url} [Status: ${status}] - Completed in ${
              Date.now() - startTime
            }ms`,
          );
        },
        error: (err) => {
          this.logger.error(`[CID: ${correlationId}] Request ${method} ${url} Failed with error: ${err.message || err}`);
        },
      }),
    );
  }
}
