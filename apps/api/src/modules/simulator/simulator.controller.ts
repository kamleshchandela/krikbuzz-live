import { Body, Controller, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import {
  SimulateRequestSchema,
  type SimulateResponse,
} from '@krikbuzz/contracts';
import { Roles } from '../../common/auth.decorators.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { SimulatorService } from './simulator.service.js';

@Controller('matches/:id/simulate')
export class SimulatorController {
  constructor(@Inject(SimulatorService) private readonly simulator: SimulatorService) {}

  @Roles('admin')
  @Post()
  @HttpCode(HttpStatus.OK)
  async simulate(
    @Param('id') matchId: string,
    @Body(new ZodValidationPipe(SimulateRequestSchema)) body?: { count: number },
  ): Promise<SimulateResponse> {
    const count = body?.count ?? 1;
    return this.simulator.stepMatch(matchId, count);
  }
}
