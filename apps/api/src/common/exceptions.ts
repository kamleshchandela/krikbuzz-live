import { HttpException, HttpStatus } from '@nestjs/common';

export class AppException extends HttpException {
  readonly code: string;
  readonly retryAfter?: number;

  constructor(
    status: HttpStatus,
    code: string,
    message: string,
    retryAfter?: number,
  ) {
    super({ error: { code, message } }, status);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}
