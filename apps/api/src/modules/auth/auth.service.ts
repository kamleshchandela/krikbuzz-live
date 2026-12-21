import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import argon2 from 'argon2';
import { SignJWT } from 'jose';
import type {
  AuthResponse,
  LoginRequest,
  MeResponse,
  SignupRequest,
  UserPublic,
} from '@krikbuzz/contracts';
import type { AppEnv } from '../../config/env.js';
import { ENV_TOKEN } from '../../common/auth.guard.js';
import { AppException } from '../../common/exceptions.js';
import { AuthRepository, type UserRow } from './auth.repository.js';

@Injectable()
export class AuthService {
  private readonly secretKey: Uint8Array;

  constructor(
    @Inject(AuthRepository) private readonly repo: AuthRepository,
    @Inject(ENV_TOKEN) env: AppEnv,
  ) {
    this.secretKey = new TextEncoder().encode(env.JWT_SECRET);
  }

  async signup(dto: SignupRequest): Promise<AuthResponse> {
    const existing = await this.repo.findByEmail(dto.email);
    if (existing) {
      throw new AppException(
        HttpStatus.CONFLICT,
        'EMAIL_EXISTS',
        'An account with this email already exists',
      );
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    try {
      const created = await this.repo.createFan({
        email: dto.email,
        name: dto.name,
        passwordHash,
      });
      const user = this.toPublicUser(created);
      const token = await this.signToken(user);
      return { token, user };
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr?.code === '23505') {
        throw new AppException(
          HttpStatus.CONFLICT,
          'EMAIL_EXISTS',
          'An account with this email already exists',
        );
      }
      throw err;
    }
  }

  async login(dto: LoginRequest): Promise<AuthResponse> {
    const found = await this.repo.findByEmail(dto.email);
    if (!found) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'INVALID_CREDENTIALS',
        'Invalid email or password',
      );
    }

    const valid = await argon2.verify(found.passwordHash, dto.password);
    if (!valid) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'INVALID_CREDENTIALS',
        'Invalid email or password',
      );
    }

    const user = this.toPublicUser(found);
    const token = await this.signToken(user);
    return { token, user };
  }

  async me(userId: string): Promise<MeResponse> {
    const found = await this.repo.findById(userId);
    if (!found) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'User not found');
    }
    return { user: this.toPublicUser(found) };
  }

  private toPublicUser(row: UserRow): UserPublic {
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private async signToken(user: UserPublic): Promise<string> {
    return new SignJWT({
      email: user.email,
      name: user.name,
      role: user.role,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(this.secretKey);
  }
}
