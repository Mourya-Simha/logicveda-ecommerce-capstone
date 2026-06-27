import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
} from '@nestjs/common';
import { Response, Request } from 'express';
import { CORRELATION_ID_HEADER } from '@my/common';

// ─── F-08: HttpExceptionFilter updated to include correlationId ───────────────
// Every error response now includes the x-correlation-id so clients can report
// the exact ID to support for log correlation.
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception.getStatus();

    // Read the correlation ID that CorrelationIdMiddleware attached
    const correlationId = request.headers[CORRELATION_ID_HEADER] as string;

    const exceptionResponse = exception.getResponse();

    if (typeof exceptionResponse === 'object') {
      response.status(status).json({
        success: false,
        timestamp: new Date().toISOString(),
        correlationId,               // ← F-08: traceable across logs
        message: exception.message,
        errors: (exceptionResponse as any).errors || exceptionResponse,
      });
    } else {
      response.status(status).json({
        success: false,
        timestamp: new Date().toISOString(),
        correlationId,               // ← F-08: traceable across logs
        message: exception.message,
      });
    }
  }
}
