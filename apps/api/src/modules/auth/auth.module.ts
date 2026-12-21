import { Module } from '@nestjs/common';
import { RateLimiterService } from '../../common/rate-limiter.service.js';
import { AuthController } from './auth.controller.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService } from './auth.service.js';

@Module({
  controllers: [AuthController],
  providers: [AuthRepository, AuthService, RateLimiterService],
  exports: [AuthService, AuthRepository, RateLimiterService],
})
export class AuthModule {}
