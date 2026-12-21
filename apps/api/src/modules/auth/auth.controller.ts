import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  LoginRequestSchema,
  SignupRequestSchema,
  type AuthResponse,
  type LoginRequest,
  type MeResponse,
  type SignupRequest,
} from '@krikbuzz/contracts';
import type { AppEnv } from '../../config/env.js';
import { CurrentUser, Public, Roles, type AuthUser } from '../../common/auth.decorators.js';
import { ENV_TOKEN } from '../../common/auth.guard.js';
import { AppException } from '../../common/exceptions.js';
import { RateLimiterService } from '../../common/rate-limiter.service.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(RateLimiterService) private readonly rateLimiter: RateLimiterService,
    @Inject(ENV_TOKEN) private readonly env: AppEnv,
  ) {}

  private async checkAuthRateLimit(req: FastifyRequest): Promise<void> {
    const ip = req.ip || 'unknown';
    const res = await this.rateLimiter.consume(
      `auth:${ip}`,
      this.env.AUTH_RATE_LIMIT_MAX,
      60_000,
    );
    if (!res.allowed) {
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        'RATE_LIMITED',
        'Too many authentication attempts. Please try again shortly.',
        res.retryAfterSeconds,
      );
    }
  }

  @Public()
  @Post('signup')
  @HttpCode(HttpStatus.CREATED)
  async signup(
    @Req() req: FastifyRequest,
    @Body(new ZodValidationPipe(SignupRequestSchema)) body: SignupRequest,
  ): Promise<AuthResponse> {
    await this.checkAuthRateLimit(req);
    return this.authService.signup(body);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Req() req: FastifyRequest,
    @Body(new ZodValidationPipe(LoginRequestSchema)) body: LoginRequest,
  ): Promise<AuthResponse> {
    await this.checkAuthRateLimit(req);
    return this.authService.login(body);
  }

  @Roles('fan')
  @Get('me')
  async me(@CurrentUser() user: AuthUser): Promise<MeResponse> {
    return this.authService.me(user.id);
  }
}
