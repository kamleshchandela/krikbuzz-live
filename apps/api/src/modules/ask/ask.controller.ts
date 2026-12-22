import { Body, Controller, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import { AskRequestSchema, type AskRequest, type AskResponse } from '@krikbuzz/contracts';
import { CurrentUser, Roles, type AuthUser } from '../../common/auth.decorators.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { AskService } from './ask.service.js';

@Controller('matches/:id/ask')
export class AskController {
  constructor(@Inject(AskService) private readonly askService: AskService) {}

  @Roles('fan')
  @Post()
  @HttpCode(HttpStatus.OK)
  async ask(
    @Param('id') matchId: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(AskRequestSchema)) body: AskRequest,
  ): Promise<AskResponse> {
    return this.askService.ask(matchId, user.id, body.question);
  }
}
