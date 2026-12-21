import path from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import {
  DEMO_TEAM_A,
  DEMO_TEAM_B,
  PRACTICE_TEAM_A,
  PRACTICE_TEAM_B,
  createInitialMatchState,
  selectScriptForCycle,
} from '@krikbuzz/cricket-engine';
import { loadEnv } from '../config/env.js';
import { createDatabaseClient } from './client.js';
import { matches, users } from './schema/index.js';

export async function runSeed(env = loadEnv()): Promise<void> {
  const { pool, db } = createDatabaseClient(env.DATABASE_URL);
  try {
    const adminEmail = env.ADMIN_EMAIL.trim().toLowerCase();
    const existingAdmin = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, adminEmail))
      .limit(1);

    if (existingAdmin.length === 0) {
      const passwordHash = await argon2.hash(env.ADMIN_PASSWORD, {
        type: argon2.argon2id,
      });
      await db.insert(users).values({
        email: adminEmail,
        name: 'Match Admin',
        passwordHash,
        role: 'admin',
      });
    }

    const demoScript = selectScriptForCycle(env.SIM_SEED, 1);
    const demoState = createInitialMatchState(
      'demo',
      'Bengaluru Blaze vs Mumbai Mariners',
      DEMO_TEAM_A,
      DEMO_TEAM_B,
      1,
      demoScript,
      0,
    );

    await db
      .insert(matches)
      .values({
        id: 'demo',
        title: demoState.title,
        teamA: DEMO_TEAM_A,
        teamB: DEMO_TEAM_B,
        status: 'live',
        cycle: 1,
        scriptNo: demoScript,
        innings: 1,
        ballIndex: 0,
        lastSeq: 0,
        state: demoState,
      })
      .onConflictDoNothing({ target: matches.id });

    const practiceScript = selectScriptForCycle(`${env.SIM_SEED}:practice`, 1);
    const practiceState = createInitialMatchState(
      'practice',
      'Chennai Sparks vs Delhi Mavericks',
      PRACTICE_TEAM_A,
      PRACTICE_TEAM_B,
      1,
      practiceScript,
      0,
    );

    await db
      .insert(matches)
      .values({
        id: 'practice',
        title: practiceState.title,
        teamA: PRACTICE_TEAM_A,
        teamB: PRACTICE_TEAM_B,
        status: 'live',
        cycle: 1,
        scriptNo: practiceScript,
        innings: 1,
        ballIndex: 0,
        lastSeq: 0,
        state: practiceState,
      })
      .onConflictDoNothing({ target: matches.id });
  } finally {
    await pool.end();
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  runSeed()
    .then(() => {
      console.log('Seed completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
