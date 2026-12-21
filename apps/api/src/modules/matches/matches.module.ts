import { Module } from '@nestjs/common';
import { MatchesController } from './matches.controller.js';
import { MatchesRepository } from './matches.repository.js';
import { MatchesService } from './matches.service.js';
import { MatchesSnapshotService } from './matches.snapshot.js';

@Module({
  controllers: [MatchesController],
  providers: [MatchesRepository, MatchesSnapshotService, MatchesService],
  exports: [MatchesRepository, MatchesSnapshotService, MatchesService],
})
export class MatchesModule {}
