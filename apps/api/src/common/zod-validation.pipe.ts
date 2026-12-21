import { HttpStatus, PipeTransform } from '@nestjs/common';
import type { ZodSchema } from 'zod';
import { AppException } from './exceptions.js';

export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      const msg = parsed.error.issues
        .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
        .join('; ');
      throw new AppException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', msg);
    }
    return parsed.data;
  }
}
