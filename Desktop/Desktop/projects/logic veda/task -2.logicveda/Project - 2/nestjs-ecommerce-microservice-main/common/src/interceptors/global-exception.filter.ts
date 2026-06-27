import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { Request, Response } from 'express';
import { CORRELATION_ID_HEADER } from './correlation-id.middleware';

// ─── F-09: Global Exception Filter ───────────────────────────────────────────
// Catches EVERY unhandled exception (HttpException, RpcException, or raw Error)
// and formats a standardized JSON error response containing:
//   • statusCode  — HTTP status number
//   • message     — human-readable error message
//   • error       — short error label (e.g. "Not Found")
//   • path        — the request URL that triggered the error
//   • timestamp   — ISO-8601 datetime
//   • correlationId — x-correlation-id header for distributed tracing
//
// Applied via app.useGlobalFilters(new GlobalExceptionFilter()) in main.ts.
// It is designed for the api-gateway (HTTP context).
// The existing AllExceptionsFilter (RPC) stays in the TCP microservices.
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    console.error('DEBUG EXCEPTION:', exception);
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    // ─── F-08: Attach correlationId to every error response ─────────────────
    const correlationId =
      (request?.headers?.[CORRELATION_ID_HEADER] as string) || 'n/a';

    // ─── Resolve HTTP status + message from any exception type ───────────────
    const { statusCode, message, error } = this.resolveError(exception);

    const errorBody = {
      success: false,
      statusCode,
      error,
      message,
      path: request?.url ?? 'unknown',
      timestamp: new Date().toISOString(),
      correlationId,
    };

    // Structured log: one line per error with all context
    this.logger.error(
      `[${correlationId}] ${statusCode} ${request?.method ?? ''} ${request?.url ?? ''} — ${message}`,
      exception instanceof Error 
        ? exception.stack 
        : (typeof exception === 'object' && exception !== null ? JSON.stringify(exception) : String(exception)),
      GlobalExceptionFilter.name,
    );

    // ─── Set CORS headers explicitly on the error response ───────────────────
    const origin = request?.headers?.origin;
    if (origin) {
      response.setHeader('Access-Control-Allow-Origin', origin as string);
      response.setHeader('Access-Control-Allow-Credentials', 'true');
      response.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, x-correlation-id');
    }

    response.status(statusCode).json(errorBody);
  }

  // ─── Unified error resolver ────────────────────────────────────────────────
  // Handles HttpException, RpcException (from TCP microservices via gateway),
  // and plain Error objects gracefully.
  private resolveError(exception: unknown): {
    statusCode: number;
    message: string;
    error: string;
  } {
    // ── Case 1: Standard NestJS HttpException ──────────────────────────────
    if (
      exception instanceof HttpException ||
      (exception && typeof exception === 'object' && typeof (exception as any).getStatus === 'function')
    ) {
      const httpEx = exception as HttpException;
      const status = httpEx.getStatus();
      const res = httpEx.getResponse();

      if (typeof res === 'object' && res !== null) {
        const r = res as Record<string, any>;
        return {
          statusCode: status,
          message: r['message'] ?? httpEx.message,
          error: r['error'] ?? HttpStatus[status] ?? 'Error',
        };
      }
      return {
        statusCode: status,
        message: typeof res === 'string' ? res : httpEx.message,
        error: HttpStatus[status] ?? 'Error',
      };
    }

    // ── Case 2: RpcException bubbled up through the TCP gateway ────────────
    // The gateway's ClientProxy wraps microservice RPC errors as plain objects
    // in the error stream — they arrive as plain JS objects, not class instances.
    if (
      exception instanceof RpcException ||
      (exception && typeof exception === 'object' && typeof (exception as any).getError === 'function')
    ) {
      const rpcEx = exception as RpcException;
      const err = rpcEx.getError() as any;
      const code = Number(err?.code ?? err?.statusCode ?? 500);
      const httpCode = code >= 100 && code < 600 ? code : 500;
      return {
        statusCode: httpCode,
        message: err?.message ?? 'Internal server error',
        error: HttpStatus[httpCode] ?? 'Internal Server Error',
      };
    }

    // ── Case 3: Plain object thrown by ClientProxy (RPC error on the wire) ──
    // When a microservice throws an RpcException, the gateway's ClientProxy
    // converts it to a plain object in the Observable error path. That object
    // lands here as an unknown exception.
    if (typeof exception === 'object' && exception !== null) {
      const err = exception as Record<string, any>;
      const code = Number(err['statusCode'] ?? err['code'] ?? 500);
      const httpCode = code >= 100 && code < 600 ? code : 500;
      return {
        statusCode: httpCode,
        message: err['message'] ?? 'Internal server error',
        error: HttpStatus[httpCode] ?? 'Internal Server Error',
      };
    }

    // ── Case 4: Truly unknown / string / primitive ─────────────────────────
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message:
        exception instanceof Error
          ? exception.message
          : String(exception ?? 'An unexpected error occurred'),
      error: 'Internal Server Error',
    };
  }
}
