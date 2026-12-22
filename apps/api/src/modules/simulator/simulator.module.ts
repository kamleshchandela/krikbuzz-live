import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { MatchesModule } from '../matches/matches.module.js';
import { PredictionsModule } from '../predictions/predictions.module.js';
import { PushModule } from '../push/push.module.js';
import { SimulatorController } from './simulator.controller.js';
import { SimulatorService } from './simulator.service.js';

@Module({
  imports: [MatchesModule, PredictionsModule, ChatModule, AiModule, PushModule],
  controllers: [SimulatorController],
  providers: [SimulatorService],
  exports: [SimulatorService],
})
export class SimulatorModule {}
