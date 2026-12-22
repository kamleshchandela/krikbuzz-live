import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import { z } from 'zod';
import { PushSubscribeRequestSchema, type PushSubscribeRequest } from '@krikbuzz/contracts';
import { CurrentUser, Public, Roles, type AuthUser } from '../../common/auth.decorators.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { PushService } from './push.service.js';

const UnsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

@Controller('push')
export class PushController {
  constructor(@Inject(PushService) private readonly pushService: PushService) {}

  @Public()
  @Get('vapid-public-key')
  getPublicKey(): { publicKey: string | null } {
    return { publicKey: this.pushService.getPublicKey() };
  }

  @Roles('fan')
  @Post('subscribe')
  @HttpCode(HttpStatus.CREATED)
  async subscribe(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(PushSubscribeRequestSchema)) body: PushSubscribeRequest,
  ): Promise<{ subscribed: boolean }> {
    return this.pushService.subscribe(user.id, body);
  }

  @Roles('fan')
  @Delete('subscribe')
  @HttpCode(HttpStatus.OK)
  async unsubscribe(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(UnsubscribeSchema)) body: { endpoint: string },
  ): Promise<{ unsubscribed: boolean }> {
    return this.pushService.unsubscribe(user.id, body.endpoint);
  }
}
