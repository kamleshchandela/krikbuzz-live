import type {
  BallEvent,
  BatterScorecardEntry,
  BowlerScorecardEntry,
  ExtraType,
  ExtrasBreakdown,
  FallOfWicket,
  TeamInfo,
  WicketType,
  WindowSlot,
} from '@krikbuzz/contracts';

export interface DeliveryInput {
  batterRuns: number;
  extraType: ExtraType;
  extraRuns?: number; // physical runs taken on wide/bye/legbye/noball (excluding the 1 penalty run)
  wicket?: {
    kind: WicketType;
    fielderId?: string;
    runOutNonStriker?: boolean;
  } | null;
  bowlerId?: string;
}

export interface InningsInternalState {
  innings: 1 | 2;
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  currentOver: number; // 1..20
  deliveriesInCurrentOver: number; // total deliveries (including wides/noballs) in current over
  legalBallsInCurrentOver: number; // 0..5
  currentOverRuns: number;
  freeHit: boolean;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  lastBowlerId: string | null;
  nextBatterIndex: number; // 0..10 in batting order
  extras: ExtrasBreakdown;
  batters: Record<string, BatterScorecardEntry>;
  bowlers: Record<string, BowlerScorecardEntry>;
  fallOfWickets: FallOfWicket[];
  completed: boolean;
  target: number | null;
}

export interface MatchEngineState {
  matchId: string;
  title: string;
  teamA: TeamInfo;
  teamB: TeamInfo;
  cycle: number;
  scriptNo: number;
  ballIndex: number;
  lastSeq: number;
  currentInnings: 1 | 2;
  innings1: InningsInternalState;
  innings2: InningsInternalState | null;
  resultText: string | null;
  lockedSlot: WindowSlot | null;
  openSlot: WindowSlot;
}

export interface ApplyDeliveryResult {
  nextState: MatchEngineState;
  ballEvent: BallEvent;
  overStarted: WindowSlot | null;
  overEnded: { cycle: number; innings: 1 | 2; over: number; runs: number } | null;
  inningsEnded: { cycle: number; innings: 1 | 2 } | null;
  matchEnded: { cycle: number; resultText: string } | null;
}
