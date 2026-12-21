import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@krikbuzz/contracts';
import type { FastifyRequest } from 'fastify';
import { jwtVerify } from 'jose';
import type { AppEnv } from '../config/env.js';
import {
  OPTIONAL_AUTH_KEY,
  PUBLIC_KEY,
  ROLES_KEY,
  type AuthUser,
} from './auth.decorators.js';
import { AppException } from './exceptions.js';

export const ENV_TOKEN = 'APP_ENV';

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly secretKey: Uint8Array;

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(ENV_TOKEN) env: AppEnv,
  ) {
    this.secretKey = new TextEncoder().encode(env.JWT_SECRET);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const isOptional = this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredRoles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const req = context.switchToHttp().getRequest<FastifyRequest & { user?: AuthUser }>();
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      if (isPublic || isOptional) {
        return true;
      }
      throw new AppException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Missing bearer token');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      if (isOptional) return true;
      throw new AppException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Invalid bearer token');
    }

    try {
      const { payload } = await jwtVerify(token, this.secretKey, {
        algorithms: ['HS256'],
      });

      const sub = payload.sub;
      const email = payload.email;
      const name = payload.name;
      const role = payload.role;

      if (
        typeof sub !== 'string' ||
        typeof email !== 'string' ||
        typeof name !== 'string' ||
        (role !== 'fan' && role !== 'admin')
      ) {
        throw new Error('Malformed token claims');
      }

      req.user = { id: sub, email, name, role };
    } catch {
      if ((isPublic || isOptional) && !requiredRoles) {
        return true;
      }
      throw new AppException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Invalid or expired token');
    }

    if (requiredRoles && requiredRoles.length > 0) {
      const userRole = req.user.role;
      // Admin inherits fan rights (Section 2)
      const allowed =
        requiredRoles.includes(userRole) ||
        (userRole === 'admin' && requiredRoles.includes('fan'));
      if (!allowed) {
        throw new AppException(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Insufficient permissions');
      }
    }

    return true;
  }
}
