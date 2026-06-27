import * as winston from 'winston';
import 'winston-daily-rotate-file';
import { LoggerService, LogLevel } from '@nestjs/common';

// ─── F-10 / F-12: Winston Logger Service ─────────────────────────────────────
// Implements NestJS LoggerService so it can be dropped in as the global logger
// via app.useLogger(). Two transports are configured:
//
//  1. Console  — colorized, human-readable for development
//  2. Rotating error file   → logs/error-YYYY-MM-DD.log   (ERROR + above only)
//  3. Rotating combined file → logs/combined-YYYY-MM-DD.log (all levels)
//
// Files rotate daily (configurable), keeping 14 days of history.
// Each log line is structured JSON for easy machine parsing / log aggregation.
//
// Usage in main.ts:
//   import { WinstonLoggerService } from '@my/common';
//   const app = await NestFactory.create(AppModule, { bufferLogs: true });
//   app.useLogger(new WinstonLoggerService('api-gateway'));

// ─── Shared printf format: adds service context to every line ─────────────────
const serviceFormat = (serviceName: string) =>
  winston.format.printf(({ level, message, timestamp, context, trace, correlationId }) => {
    const ctx = context ? `[${context}]` : '';
    const cid = correlationId ? ` [cid:${correlationId}]` : '';
    const traceStr = trace ? `\n${trace}` : '';
    return `${timestamp} [${serviceName}] ${level}${ctx}${cid}: ${message}${traceStr}`;
  });

// ─── Console transport (colorized, for development) ──────────────────────────
const consoleTransport = (serviceName: string) =>
  new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize({ all: true }),
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      serviceFormat(serviceName),
    ),
  });

// ─── Rotating file transport factory ─────────────────────────────────────────
const rotatingFileTransport = (
  serviceName: string,
  filename: string,
  level?: string,
) =>
  new (winston.transports as any).DailyRotateFile({
    filename: `logs/${serviceName}/${filename}-%DATE%.log`,
    datePattern: 'YYYY-MM-DD',
    zippedArchive: true,     // compress old files with gzip
    maxSize: '20m',          // rotate if file exceeds 20 MB
    maxFiles: '14d',         // keep 14 days of logs
    level,                   // undefined = all levels; 'error' = errors only
    format: winston.format.combine(
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      // Structured JSON for log aggregators (ELK, CloudWatch, etc.)
      winston.format.json(),
    ),
  });

export class WinstonLoggerService implements LoggerService {
  private readonly logger: winston.Logger;

  constructor(private readonly serviceName: string = 'app') {
    this.logger = winston.createLogger({
      // Log everything DEBUG and above; prod deployments can raise this via env
      level: process.env.LOG_LEVEL || 'debug',
      defaultMeta: { service: serviceName },
      transports: [
        // ─── F-10: Console transport ───────────────────────────────────────
        consoleTransport(serviceName),

        // ─── F-12: Rotating file transports ───────────────────────────────
        // All levels (debug, info, warn, error)
        rotatingFileTransport(serviceName, 'combined'),
        // Errors only — fast grep-able file for on-call engineers
        rotatingFileTransport(serviceName, 'error', 'error'),
      ],
    });
  }

  // ─── NestJS LoggerService interface ──────────────────────────────────────
  log(message: any, context?: string) {
    this.logger.info(this.normaliseMessage(message), { context });
  }

  error(message: any, trace?: string, context?: string) {
    this.logger.error(this.normaliseMessage(message), { trace, context });
  }

  warn(message: any, context?: string) {
    this.logger.warn(this.normaliseMessage(message), { context });
  }

  debug(message: any, context?: string) {
    this.logger.debug(this.normaliseMessage(message), { context });
  }

  verbose(message: any, context?: string) {
    this.logger.verbose(this.normaliseMessage(message), { context });
  }

  // Convenience: log with correlationId (call from services/filters)
  logWithCid(level: LogLevel, message: string, correlationId: string, context?: string) {
    const winstonLevel = level === 'log' ? 'info' : level;
    this.logger.log(winstonLevel, message, { context, correlationId });
  }

  // ─── Utility: normalise objects/errors to strings ─────────────────────────
  private normaliseMessage(message: any): string {
    if (typeof message === 'string') return message;
    if (message instanceof Error) return message.message;
    try {
      return JSON.stringify(message);
    } catch {
      return String(message);
    }
  }
}
