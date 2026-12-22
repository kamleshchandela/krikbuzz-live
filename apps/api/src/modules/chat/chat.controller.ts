import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateChatRequestSchema,
  type ChatMessage,
  type CreateChatRequest,
} from '@krikbuzz/contracts';
import { CurrentUser, Public, Roles, type AuthUser } from '../../common/auth.decorators.js';
import { AppException } from '../../common/exceptions.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { ChatService } from './chat.service.js';

@Controller('matches/:id/chat')
export class ChatController {
  constructor(@Inject(ChatService) private readonly chatService: ChatService) {}

  @Public()
  @Get()
  async getMessages(
    @Param('id') matchId: string,
    @Query('before') beforeRaw?: string,
  ): Promise<{ messages: ChatMessage[] }> {
    let beforeId: number | undefined;
    if (beforeRaw !== undefined && beforeRaw !== '') {
      const parsed = Number(beforeRaw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Query parameter "before" must be a positive integer',
        );
      }
      beforeId = parsed;
    }
    return this.chatService.listMessages(matchId, beforeId);
  }

  @Roles('fan')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async postMessage(
    @Param('id') matchId: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(CreateChatRequestSchema)) body: CreateChatRequest,
  ): Promise<{ message: ChatMessage }> {
    return this.chatService.sendMessage(matchId, user, body.text);
  }
}
