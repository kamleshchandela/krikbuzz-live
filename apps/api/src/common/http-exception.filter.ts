import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppException } from './exceptions.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const candidateIndexHtml = [
  path.resolve(currentDir, '../../../web/dist/index.html'),
  path.resolve(currentDir, '../../../../web/dist/index.html'),
].find((p) => fs.existsSync(p));
const cachedIndexHtml = candidateIndexHtml ? fs.readFileSync(candidateIndexHtml, 'utf8') : null;

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred';

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      const body = exception.getResponse() as { error?: { message?: string } };
      message = body.error?.message ?? exception.message;
      if (exception.retryAfter !== undefined) {
        void reply.header('Retry-After', String(exception.retryAfter));
      }
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const resp = exception.getResponse();
      if (typeof resp === 'object' && resp !== null && 'error' in resp) {
        const errObj = (resp as { error: { code?: string; message?: string } }).error;
        code = errObj.code ?? statusToCode(status);
        message = errObj.message ?? exception.message;
      } else if (typeof resp === 'object' && resp !== null && 'message' in resp) {
        const rawMsg = (resp as { message: string | string[] }).message;
        message = Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg;
        code = statusToCode(status);
      } else {
        code = statusToCode(status);
        message = exception.message;
      }
    } else if (exception instanceof Error) {
      // Fastify body limit error (FST_ERR_CTP_BODY_TOO_LARGE)
      const fastifyErr = exception as Error & { statusCode?: number; code?: string };
      if (fastifyErr.statusCode === 413 || fastifyErr.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
        status = HttpStatus.PAYLOAD_TOO_LARGE;
        code = 'PAYLOAD_TOO_LARGE';
        message = 'Request body exceeds 10 KB limit';
      }
    }

    if (
      status === HttpStatus.NOT_FOUND &&
      cachedIndexHtml &&
      request.method === 'GET' &&
      !request.url.startsWith('/api') &&
      !request.url.startsWith('/ws')
    ) {
      void reply.status(200).type('text/html; charset=utf-8').send(cachedIndexHtml);
      return;
    }

    void reply.status(status).send({
      error: {
        code,
        message,
      },
    });
  }
}

function statusToCode(status: number): string {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 422:
      return 'UNPROCESSABLE_ENTITY';
    case 429:
      return 'RATE_LIMITED';
    default:
      return 'INTERNAL_ERROR';
  }
}
