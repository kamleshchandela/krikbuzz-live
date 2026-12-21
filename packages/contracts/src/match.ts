import { z } from 'zod';

export const PlayerRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.enum(['batter', 'bowler', 'allrounder', 'keeper']).optional(),
});
export type PlayerRef = z.infer<typeof PlayerRefSchema>;

export const TeamInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortName: z.string(),
  color: z.string(),
  players: z.array(PlayerRefSchema),
});
export type TeamInfo = z.infer<typeof TeamInfoSchema>;

export const ExtraTypeSchema = z.enum(['wide', 'noball', 'bye', 'legbye']).nullable();
export type ExtraType = z.infer<typeof ExtraTypeSchema>;

export const WicketTypeSchema = z.enum([
  'bowled',
  'caught',
  'lbw',
  'runout',
  'stumped',
  'hitwicket',
]);
export type WicketType = z.infer<typeof WicketTypeSchema>;

export const WicketInfoSchema = z.object({
  kind: WicketTypeSchema,
  playerOutId: z.string(),
  playerOutName: z.string(),
  fielderId: z.string().nullable().optional(),
  fielderName: z.string().nullable().optional(),
});
export type WicketInfo = z.infer<typeof WicketInfoSchema>;

export const BallScoreSchema = z.object({
  runs: z.number().int().min(0),
  wickets: z.number().int().min(0).max(10),
  overs: z.string(),
  runRate: z.number().min(0),
  target: z.number().int().nullable(),
});
export type BallScore = z.infer<typeof BallScoreSchema>;

export const BallEventSchema = z.object({
  type: z.literal('ball'),
  seq: z.number().int().min(1),
  matchId: z.string(),
  cycle: z.number().int().min(1),
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(1).max(20),
  ballInOver: z.number().int().min(1),
  legal: z.boolean(),
  batter: z.object({ id: z.string(), name: z.string() }),
  nonStriker: z.object({ id: z.string(), name: z.string() }),
  bowler: z.object({ id: z.string(), name: z.string() }),
  runs: z.object({
    batter: z.number().int().min(0),
    extras: z.number().int().min(0),
    total: z.number().int().min(0),
  }),
  extraType: ExtraTypeSchema,
  wicket: WicketInfoSchema.nullable(),
  score: BallScoreSchema,
  commentary: z.string().nullable(),
  commentarySource: z.enum(['gemini', 'groq', 'template']).nullable().optional(),
  emittedAt: z.string(),
});
export type BallEvent = z.infer<typeof BallEventSchema>;

export const BatterScorecardEntrySchema = z.object({
  playerId: z.string(),
  name: z.string(),
  runs: z.number().int().min(0),
  balls: z.number().int().min(0),
  fours: z.number().int().min(0),
  sixes: z.number().int().min(0),
  strikeRate: z.number().min(0),
  isOut: z.boolean(),
  dismissal: z.string().nullable(),
  battingOrder: z.number().int().min(1),
});
export type BatterScorecardEntry = z.infer<typeof BatterScorecardEntrySchema>;

export const BowlerScorecardEntrySchema = z.object({
  playerId: z.string(),
  name: z.string(),
  overs: z.string(),
  legalBalls: z.number().int().min(0),
  maidens: z.number().int().min(0),
  runsConceded: z.number().int().min(0),
  wickets: z.number().int().min(0),
  economy: z.number().min(0),
  wides: z.number().int().min(0),
  noBalls: z.number().int().min(0),
});
export type BowlerScorecardEntry = z.infer<typeof BowlerScorecardEntrySchema>;

export const ExtrasBreakdownSchema = z.object({
  wides: z.number().int().min(0),
  noBalls: z.number().int().min(0),
  byes: z.number().int().min(0),
  legByes: z.number().int().min(0),
  total: z.number().int().min(0),
});
export type ExtrasBreakdown = z.infer<typeof ExtrasBreakdownSchema>;

export const FallOfWicketSchema = z.object({
  wicketNo: z.number().int().min(1),
  score: z.number().int().min(0),
  overs: z.string(),
  playerId: z.string(),
  playerName: z.string(),
});
export type FallOfWicket = z.infer<typeof FallOfWicketSchema>;

export const InningsScorecardSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2)]),
  battingTeamId: z.string(),
  bowlingTeamId: z.string(),
  runs: z.number().int().min(0),
  wickets: z.number().int().min(0).max(10),
  legalBalls: z.number().int().min(0).max(120),
  overs: z.string(),
  runRate: z.number().min(0),
  target: z.number().int().nullable(),
  requiredRunRate: z.number().nullable(),
  extras: ExtrasBreakdownSchema,
  batters: z.array(BatterScorecardEntrySchema),
  bowlers: z.array(BowlerScorecardEntrySchema),
  fallOfWickets: z.array(FallOfWicketSchema),
  completed: z.boolean(),
});
export type InningsScorecard = z.infer<typeof InningsScorecardSchema>;

export const MatchStatusSchema = z.enum(['live', 'completed', 'scheduled']);
export type MatchStatus = z.infer<typeof MatchStatusSchema>;

export const WindowSlotSchema = z.object({
  cycle: z.number().int().min(1),
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(1).max(20),
});
export type WindowSlot = z.infer<typeof WindowSlotSchema>;

export const PredictionWindowSchema = z.object({
  open: WindowSlotSchema,
  locked: WindowSlotSchema.nullable(),
});
export type PredictionWindow = z.infer<typeof PredictionWindowSchema>;

export const MatchSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  status: MatchStatusSchema,
  cycle: z.number().int().min(1),
  innings: z.union([z.literal(1), z.literal(2)]),
  lastSeq: z.number().int().min(0),
  teamA: TeamInfoSchema,
  teamB: TeamInfoSchema,
  currentScore: BallScoreSchema.extend({
    requiredRunRate: z.number().nullable(),
    battingTeamId: z.string(),
    bowlingTeamId: z.string(),
    freeHit: z.boolean(),
    strikerId: z.string().nullable(),
    nonStrikerId: z.string().nullable(),
    bowlerId: z.string().nullable(),
    resultText: z.string().nullable(),
  }),
});
export type MatchSummary = z.infer<typeof MatchSummarySchema>;

export const MatchDetailResponseSchema = z.object({
  match: MatchSummarySchema,
  score: MatchSummarySchema.shape.currentScore,
  scorecard: z.object({
    innings1: InningsScorecardSchema,
    innings2: InningsScorecardSchema.nullable(),
  }),
  openWindow: WindowSlotSchema,
  lockedWindow: WindowSlotSchema.nullable(),
});
export type MatchDetailResponse = z.infer<typeof MatchDetailResponseSchema>;

export const BallsResponseSchema = z.object({
  balls: z.array(BallEventSchema),
  latestSeq: z.number().int().min(0),
});
export type BallsResponse = z.infer<typeof BallsResponseSchema>;

export const SimulateRequestSchema = z
  .object({
    count: z.number().int().min(1).max(36).optional().default(1),
  })
  .optional()
  .default({ count: 1 });
export type SimulateRequest = z.infer<typeof SimulateRequestSchema>;

export const SimulateResponseSchema = z.object({
  balls: z.array(BallEventSchema),
  latestSeq: z.number().int().min(0),
});
export type SimulateResponse = z.infer<typeof SimulateResponseSchema>;
