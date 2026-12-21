import { Controller, Get, HttpStatus, Inject, Param, Query } from '@nestjs/common';
import type { BallsResponse, MatchDetailResponse, MatchSummary } from '@krikbuzz/contracts';
import { Public } from '../../common/auth.decorators.js';
import { AppException } from '../../common/exceptions.js';
import { MatchesService } from './matches.service.js';

@Controller('matches')
export class MatchesController {
  constructor(@Inject(MatchesService) private readonly matchesService: MatchesService) {}

  @Public()
  @Get()
  async listMatches(): Promise<{ matches: MatchSummary[] }> {
    return this.matchesService.listMatches();
  }

  @Public()
  @Get(':id')
  async getMatch(@Param('id') id: string): Promise<MatchDetailResponse> {
    return this.matchesService.getMatchDetail(id);
  }

  @Public()
  @Get(':id/balls')
  async getBalls(
    @Param('id') id: string,
    @Query('since') sinceRaw?: string,
  ): Promise<BallsResponse> {
    let since = 0;
    if (sinceRaw !== undefined && sinceRaw !== '') {
      const parsed = Number(sinceRaw);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Query parameter "since" must be a non-negative integer',
        );
      }
      since = parsed;
    }
    return this.matchesService.getBallsSince(id, since);
  }
}
