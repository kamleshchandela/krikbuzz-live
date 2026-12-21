import {
  bigint,
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  BallScore,
  InningsHighlight,
  TeamInfo,
  WicketInfo,
} from '@krikbuzz/contracts';
import type { MatchEngineState } from '@krikbuzz/cricket-engine';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').$type<'fan' | 'admin'>().notNull().default('fan'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const matches = pgTable('matches', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  teamA: jsonb('team_a').$type<TeamInfo>().notNull(),
  teamB: jsonb('team_b').$type<TeamInfo>().notNull(),
  status: text('status').$type<'live' | 'completed' | 'scheduled'>().notNull().default('live'),
  cycle: integer('cycle').notNull().default(1),
  scriptNo: integer('script_no').notNull().default(0),
  innings: integer('innings').notNull().default(1),
  ballIndex: integer('ball_index').notNull().default(0),
  lastSeq: bigint('last_seq', { mode: 'number' }).notNull().default(0),
  state: jsonb('state').$type<MatchEngineState>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const balls = pgTable(
  'balls',
  {
    matchId: text('match_id').notNull(),
    seq: bigint('seq', { mode: 'number' }).notNull(),
    cycle: integer('cycle').notNull(),
    innings: integer('innings').notNull(),
    overNo: integer('over_no').notNull(),
    ballInOver: integer('ball_in_over').notNull(),
    legal: boolean('legal').notNull(),
    batterId: text('batter_id').notNull(),
    batterName: text('batter_name').notNull(),
    nonStrikerId: text('non_striker_id').notNull(),
    nonStrikerName: text('non_striker_name').notNull(),
    bowlerId: text('bowler_id').notNull(),
    bowlerName: text('bowler_name').notNull(),
    runsBatter: integer('runs_batter').notNull(),
    runsExtra: integer('runs_extra').notNull(),
    extraType: text('extra_type').$type<'wide' | 'noball' | 'bye' | 'legbye' | null>(),
    wicket: jsonb('wicket').$type<WicketInfo | null>(),
    score: jsonb('score').$type<BallScore>().notNull(),
    commentary: text('commentary'),
    commentarySource: text('commentary_source').$type<'gemini' | 'groq' | 'template' | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.matchId, table.seq] }),
    index('idx_balls_match_cycle_inn_seq').on(
      table.matchId,
      table.cycle,
      table.innings,
      table.seq,
    ),
  ],
);

export const predictions = pgTable(
  'predictions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull(),
    matchId: text('match_id').notNull(),
    cycle: integer('cycle').notNull(),
    innings: integer('innings').notNull(),
    overNo: integer('over_no').notNull(),
    bucket: text('bucket').$type<'0-5' | '6-10' | '11+'>().notNull(),
    points: integer('points'),
    status: text('status').$type<'open' | 'scored' | 'void'>().notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('uq_predictions_user_match_cycle_inn_over').on(
      table.userId,
      table.matchId,
      table.cycle,
      table.innings,
      table.overNo,
    ),
    index('idx_predictions_match_cycle_inn_over').on(
      table.matchId,
      table.cycle,
      table.innings,
      table.overNo,
    ),
  ],
);

export const leaderboard = pgTable(
  'leaderboard',
  {
    matchId: text('match_id').notNull(),
    userId: uuid('user_id').notNull(),
    points: integer('points').notNull().default(0),
    correct: integer('correct').notNull().default(0),
    total: integer('total').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.matchId, table.userId] }),
    index('idx_leaderboard_match_points').on(table.matchId, table.points),
  ],
);

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    matchId: text('match_id').notNull(),
    userId: uuid('user_id').notNull(),
    userName: text('user_name').notNull(),
    text: text('text').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_chat_match_id_desc').on(table.matchId, table.id)],
);

export const commentaryCache = pgTable('commentary_cache', {
  factsHash: text('facts_hash').primaryKey(),
  text: text('text').notNull(),
  source: text('source').$type<'gemini' | 'groq' | 'template'>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const inningsSummaries = pgTable(
  'innings_summaries',
  {
    matchId: text('match_id').notNull(),
    cycle: integer('cycle').notNull(),
    innings: integer('innings').notNull(),
    highlights: jsonb('highlights').$type<InningsHighlight[]>().notNull(),
    text: text('text').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.matchId, table.cycle, table.innings] })],
);

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  endpoint: text('endpoint').notNull().unique(),
  keys: jsonb('keys').$type<{ p256dh: string; auth: string }>().notNull(),
  lastSentAt: timestamp('last_sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
