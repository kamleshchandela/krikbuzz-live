import { z } from 'zod';
import { BallEventSchema, MatchDetailResponseSchema, WindowSlotSchema } from './match.js';

export const PredictionBucketSchema = z.enum(['0-5', '6-10', '11+']);
export type PredictionBucket = z.infer<typeof PredictionBucketSchema>;

export const CreatePredictionRequestSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(1).max(20),
  bucket: PredictionBucketSchema,
});
export type CreatePredictionRequest = z.infer<typeof CreatePredictionRequestSchema>;

export const PredictionRecordSchema = z.object({
  id: z.string(),
  userId: z.string(),
  matchId: z.string(),
  cycle: z.number().int().min(1),
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(1).max(20),
  bucket: PredictionBucketSchema,
  points: z.number().int().nullable(),
  status: z.enum(['open', 'scored', 'void']),
  createdAt: z.string(),
});
export type PredictionRecord = z.infer<typeof PredictionRecordSchema>;

export const LeaderboardEntrySchema = z.object({
  rank: z.number().int().min(1),
  userId: z.string(),
  name: z.string(),
  points: z.number().int().min(0),
  correct: z.number().int().min(0),
  total: z.number().int().min(0),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

export const LeaderboardResponseSchema = z.object({
  entries: z.array(LeaderboardEntrySchema),
  myEntry: LeaderboardEntrySchema.nullable().optional(),
});
export type LeaderboardResponse = z.infer<typeof LeaderboardResponseSchema>;

export const ChatMessageSchema = z.object({
  id: z.number().int(),
  matchId: z.string(),
  userId: z.string(),
  userName: z.string(),
  text: z.string(),
  createdAt: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const CreateChatRequestSchema = z.object({
  text: z.string().trim().min(1).max(280),
});
export type CreateChatRequest = z.infer<typeof CreateChatRequestSchema>;

export const AskIntentSchema = z.enum([
  'score',
  'top_scorer',
  'batter_stats',
  'best_bowler',
  'bowler_stats',
  'run_rate',
  'required_rate',
  'target',
  'extras',
  'boundaries',
  'sixes',
  'last_over',
  'last_wicket',
  'partnership',
  'current_players',
  'unsupported',
]);
export type AskIntent = z.infer<typeof AskIntentSchema>;

export const AskRequestSchema = z.object({
  question: z.string().trim().min(1).max(200),
});
export type AskRequest = z.infer<typeof AskRequestSchema>;

export const AskDataTableSchema = z.object({
  columns: z.array(z.string()),
  rows: z.array(z.array(z.union([z.string(), z.number()]))),
});
export type AskDataTable = z.infer<typeof AskDataTableSchema>;

export const AskResponseSchema = z.object({
  answer: z.string(),
  grounded: z.boolean(),
  intent: AskIntentSchema,
  table: AskDataTableSchema.optional(),
});
export type AskResponse = z.infer<typeof AskResponseSchema>;

export const InningsHighlightSchema = z.object({
  label: z.string(),
  value: z.string(),
});
export type InningsHighlight = z.infer<typeof InningsHighlightSchema>;

export const InningsSummaryEventSchema = z.object({
  type: z.literal('summary'),
  matchId: z.string(),
  cycle: z.number().int().min(1),
  innings: z.union([z.literal(1), z.literal(2)]),
  highlights: z.array(InningsHighlightSchema).length(3),
  text: z.string(),
});
export type InningsSummaryEvent = z.infer<typeof InningsSummaryEventSchema>;

export const WsServerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('snapshot'),
    match: MatchDetailResponseSchema.shape.match,
    score: MatchDetailResponseSchema.shape.score,
    scorecard: MatchDetailResponseSchema.shape.scorecard,
    latestSeq: z.number().int().min(0),
    openWindow: WindowSlotSchema,
    lockedWindow: WindowSlotSchema.nullable(),
  }),
  BallEventSchema,
  z.object({
    type: z.literal('commentary'),
    seq: z.number().int().min(1),
    text: z.string(),
    source: z.enum(['gemini', 'groq', 'template']),
  }),
  z.object({
    type: z.literal('chat'),
    message: ChatMessageSchema,
  }),
  z.object({
    type: z.literal('leaderboard'),
    entries: z.array(LeaderboardEntrySchema),
  }),
  z.object({
    type: z.literal('window'),
    open: WindowSlotSchema,
    locked: WindowSlotSchema.nullable(),
  }),
  z.object({
    type: z.literal('presence'),
    online: z.number().int().min(0),
  }),
  InningsSummaryEventSchema,
  z.object({
    type: z.literal('ping'),
    ts: z.number().optional(),
  }),
]);
export type WsServerMessage = z.infer<typeof WsServerMessageSchema>;

export const PushSubscribeRequestSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});
export type PushSubscribeRequest = z.infer<typeof PushSubscribeRequestSchema>;
