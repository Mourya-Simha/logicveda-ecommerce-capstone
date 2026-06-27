import { randomUUID } from 'crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

// ─── F-08: Correlation ID Middleware ─────────────────────────────────────────
// Implements distributed tracing across all HTTP requests passing through
// the api-gateway.
//
// Behaviour:
//   1. Reads the 'x-correlation-id' header from the incoming request.
//   2. If absent (new request originating from a client), generates a UUID v4.
//   3. Attaches the correlationId to req.headers so downstream middleware,
//      guards, and interceptors can forward it to microservices via TCP payload.
//   4. Reflects the correlationId back in the response header so clients
//      (and distributed tracing systems like Jaeger/Zipkin) can correlate logs.
//
// Usage: Applied globally in api-gateway/src/main.ts via app.use()
//        and in NestJS via AppModule.configure() with MiddlewareConsumer.
//
// To propagate across TCP microservice calls:
//   Pass correlationId in the TCP payload alongside the business data.
//   Microservices log it using their Logger so all log lines share the same ID.
export const CORRELATION_ID_HEADER = 'x-correlation-id';

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    // Read existing correlation ID or generate a new one
    const correlationId =
      (req.headers[CORRELATION_ID_HEADER] as string) || randomUUID();

    // Normalise: write back onto request headers so downstream code can read it
    req.headers[CORRELATION_ID_HEADER] = correlationId;

    // Echo back in the response so clients can see the correlation ID
    res.setHeader(CORRELATION_ID_HEADER, correlationId);

    next();
  }
}
