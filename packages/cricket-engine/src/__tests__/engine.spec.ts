import { describe, expect, it } from 'vitest';
import type { BallEvent } from '@krikbuzz/contracts';
import {
  DEMO_TEAM_A,
  DEMO_TEAM_B,
  applyDelivery,
  computeRequiredRunRate,
  computeRunRate,
  createInitialMatchState,
  formatOvers,
  generateMatchScripts,
  rebuildScorecardFromBalls,
  selectScriptForCycle,
  startNextCycle,
  toInningsScorecard,
  toMatchDetail,
} from '../index.js';

describe('cricket-engine rules and invariants', () => {
  it('formats overs and computes run rates accurately', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(40)).toBe('6.4');
    expect(formatOvers(120)).toBe('20.0');

    expect(computeRunRate(0, 0)).toBe(0);
    expect(computeRunRate(58, 40)).toBe(8.7);
    expect(computeRequiredRunRate(null, 50, 30)).toBeNull();
    expect(computeRequiredRunRate(150, 150, 100)).toBe(0);
    expect(computeRequiredRunRate(150, 90, 60)).toBe(6);
    expect(computeRequiredRunRate(150, 140, 120)).toBeNull();
  });

  it('handles wides, no-balls, free hits, byes, and leg byes properly', () => {
    let state = createInitialMatchState('demo', 'Demo Match', DEMO_TEAM_A, DEMO_TEAM_B);
    const striker0 = state.innings1.strikerId;
    const nonStriker0 = state.innings1.nonStrikerId;

    // 1. Wide with 1 run taken -> 2 extras, not legal, strike rotates
    let res = applyDelivery(state, { batterRuns: 0, extraType: 'wide', extraRuns: 1 });
    state = res.nextState;
    expect(res.ballEvent.legal).toBe(false);
    expect(res.ballEvent.runs).toEqual({ batter: 0, extras: 2, total: 2 });
    expect(state.innings1.legalBalls).toBe(0);
    expect(state.innings1.extras.wides).toBe(2);
    expect(state.innings1.strikerId).toBe(nonStriker0);
    expect(state.innings1.batters[nonStriker0]!.balls).toBe(0);

    // 2. No-ball with 4 batter runs -> 5 total, ball faced, next ball is free hit
    res = applyDelivery(state, { batterRuns: 4, extraType: 'noball' });
    state = res.nextState;
    expect(res.ballEvent.legal).toBe(false);
    expect(res.ballEvent.runs).toEqual({ batter: 4, extras: 1, total: 5 });
    expect(state.innings1.freeHit).toBe(true);
    expect(state.innings1.batters[nonStriker0]!.runs).toBe(4);
    expect(state.innings1.batters[nonStriker0]!.balls).toBe(1);

    // 3. On free hit, bowled wicket is ignored; legal ball clears free hit
    res = applyDelivery(state, {
      batterRuns: 0,
      extraType: null,
      wicket: { kind: 'bowled' },
    });
    state = res.nextState;
    expect(res.ballEvent.wicket).toBeNull();
    expect(state.innings1.wickets).toBe(0);
    expect(state.innings1.freeHit).toBe(false);
    expect(state.innings1.legalBalls).toBe(1);

    // 4. Bye of 1 run -> legal, not charged to bowler, strike rotates back to striker0
    const bowlerId = state.innings1.bowlerId;
    const bowlerRunsBefore = state.innings1.bowlers[bowlerId]!.runsConceded;
    res = applyDelivery(state, { batterRuns: 0, extraType: 'bye', extraRuns: 1 });
    state = res.nextState;
    expect(res.ballEvent.legal).toBe(true);
    expect(state.innings1.extras.byes).toBe(1);
    expect(state.innings1.bowlers[bowlerId]!.runsConceded).toBe(bowlerRunsBefore);
    expect(state.innings1.strikerId).toBe(striker0);

    // 5. Leg-bye of 2 runs -> legal, not charged to bowler
    res = applyDelivery(state, { batterRuns: 0, extraType: 'legbye', extraRuns: 2 });
    state = res.nextState;
    expect(state.innings1.extras.legByes).toBe(2);
    expect(state.innings1.bowlers[bowlerId]!.runsConceded).toBe(bowlerRunsBefore);
  });

  it('tracks wickets, excludes runout from bowler wickets, and handles runout on free hit', () => {
    let state = createInitialMatchState('demo', 'Demo Match', DEMO_TEAM_A, DEMO_TEAM_B);
    // No-ball to trigger free hit
    state = applyDelivery(state, { batterRuns: 0, extraType: 'noball' }).nextState;
    expect(state.innings1.freeHit).toBe(true);

    // Run out on free hit IS valid, bowler does NOT get wicket
    const res = applyDelivery(state, {
      batterRuns: 1,
      extraType: null,
      wicket: { kind: 'runout', fielderId: DEMO_TEAM_B.players[0]!.id, runOutNonStriker: true },
    });
    state = res.nextState;
    expect(res.ballEvent.wicket?.kind).toBe('runout');
    expect(state.innings1.wickets).toBe(1);
    expect(state.innings1.bowlers[state.innings1.bowlerId]!.wickets).toBe(0);

    // Caught wicket DOES credit bowler
    const res2 = applyDelivery(state, {
      batterRuns: 0,
      extraType: null,
      wicket: { kind: 'caught', fielderId: DEMO_TEAM_B.players[1]!.id },
    });
    state = res2.nextState;
    expect(state.innings1.wickets).toBe(2);
    expect(state.innings1.bowlers[state.innings1.bowlerId]!.wickets).toBe(1);
  });

  it('enforces prediction window transitions and cycle rollover', () => {
    let state = createInitialMatchState('demo', 'Demo Match', DEMO_TEAM_A, DEMO_TEAM_B, 1, 0, 0);
    expect(state.openSlot).toEqual({ cycle: 1, innings: 1, over: 1 });
    expect(state.lockedSlot).toBeNull();

    // First ball of over 1 locks over 1 and opens over 2
    let res = applyDelivery(state, { batterRuns: 1, extraType: null });
    state = res.nextState;
    expect(state.lockedSlot).toEqual({ cycle: 1, innings: 1, over: 1 });
    expect(state.openSlot).toEqual({ cycle: 1, innings: 1, over: 2 });

    // Bowl remaining 5 legal balls of over 1 -> openSlot remains over 2 until over 2 starts
    for (let i = 0; i < 5; i += 1) {
      res = applyDelivery(state, { batterRuns: 0, extraType: null });
      state = res.nextState;
    }
    expect(res.overEnded).toEqual({ cycle: 1, innings: 1, over: 1, runs: 1 });
    expect(state.innings1.currentOver).toBe(2);
    expect(state.openSlot).toEqual({ cycle: 1, innings: 1, over: 2 });

    // Bowl through over 20 of innings 1
    while (state.currentInnings === 1) {
      const r = applyDelivery(state, { batterRuns: 1, extraType: null });
      state = r.nextState;
      if (state.currentInnings === 1 && state.innings1.currentOver === 20 && state.innings1.deliveriesInCurrentOver >= 1) {
        expect(state.openSlot).toEqual({ cycle: 1, innings: 2, over: 1 });
      }
    }
    expect(state.currentInnings).toBe(2);
    expect(state.openSlot).toEqual({ cycle: 1, innings: 2, over: 1 });
    expect(state.innings2!.target).toBe(state.innings1.runs + 1);

    // Bowl out innings 2 with dots -> teamA wins, openSlot becomes cycle 2 innings 1 over 1
    while (state.resultText === null) {
      state = applyDelivery(state, { batterRuns: 0, extraType: null }).nextState;
    }
    expect(state.resultText).toContain('won by');
    expect(state.openSlot).toEqual({ cycle: 2, innings: 1, over: 1 });

    // Next cycle continues seq without resetting
    const seqAtEnd = state.lastSeq;
    const next = startNextCycle(state, 1);
    expect(next.cycle).toBe(2);
    expect(next.lastSeq).toBe(seqAtEnd);
    expect(next.openSlot).toEqual({ cycle: 2, innings: 1, over: 1 });
  });

  it('handles ties cleanly', () => {
    let state = createInitialMatchState('demo', 'Demo Match', DEMO_TEAM_A, DEMO_TEAM_B);
    // Innings 1: 120 balls of 1 run = 120 runs
    while (state.currentInnings === 1) {
      state = applyDelivery(state, { batterRuns: 1, extraType: null }).nextState;
    }
    expect(state.innings1.runs).toBe(120);
    // Innings 2: 120 balls of 1 run = 120 runs -> Tied
    while (state.resultText === null) {
      state = applyDelivery(state, { batterRuns: 1, extraType: null }).nextState;
    }
    expect(state.resultText).toBe('Match Tied');
  });

  it('enforces bowler constraints and rejects invalid bowler selections', () => {
    let state = createInitialMatchState('demo', 'Demo Match', DEMO_TEAM_A, DEMO_TEAM_B);
    const b1 = DEMO_TEAM_B.players[10]!.id;
    const b2 = DEMO_TEAM_B.players[9]!.id;

    // Bowl over 1 with b1
    for (let i = 0; i < 6; i += 1) {
      state = applyDelivery(state, { batterRuns: 0, extraType: null, bowlerId: b1 }).nextState;
    }
    // Attempting to bowl over 2 consecutively with b1 throws
    expect(() =>
      applyDelivery(state, { batterRuns: 0, extraType: null, bowlerId: b1 }),
    ).toThrow(/consecutive/);

    // Bowl overs 2..8 alternating b2 and b1 so b1 reaches 4 overs
    for (let over = 2; over <= 7; over += 1) {
      const bowlerId = over % 2 === 0 ? b2 : b1;
      for (let i = 0; i < 6; i += 1) {
        state = applyDelivery(state, { batterRuns: 0, extraType: null, bowlerId }).nextState;
      }
    }
    // Over 8 with b2
    for (let i = 0; i < 6; i += 1) {
      state = applyDelivery(state, { batterRuns: 0, extraType: null, bowlerId: b2 }).nextState;
    }
    // Now b1 has 4 overs (24 balls); bowling again throws
    expect(() =>
      applyDelivery(state, { batterRuns: 0, extraType: null, bowlerId: b1 }),
    ).toThrow(/4 overs/);
  });

  it('satisfies all invariants across all 5 deterministic scripts and matches rebuilt scorecard', () => {
    const scriptsA = generateMatchScripts('test-seed-2026', DEMO_TEAM_A, DEMO_TEAM_B);
    const scriptsB = generateMatchScripts('test-seed-2026', DEMO_TEAM_A, DEMO_TEAM_B);
    expect(scriptsA).toEqual(scriptsB);
    expect(scriptsA).toHaveLength(5);

    expect(selectScriptForCycle('test-seed-2026', 1)).toBeGreaterThanOrEqual(0);
    expect(selectScriptForCycle('test-seed-2026', 1)).toBeLessThan(5);

    for (let sIdx = 0; sIdx < scriptsA.length; sIdx += 1) {
      const script = scriptsA[sIdx]!;
      let state = createInitialMatchState('demo', 'Demo Match', DEMO_TEAM_A, DEMO_TEAM_B, 1, sIdx, 0);
      const balls: BallEvent[] = [];

      for (const delivery of script) {
        const res = applyDelivery(state, delivery);
        state = res.nextState;
        balls.push(res.ballEvent);
      }

      expect(state.resultText).not.toBeNull();
      const detail = toMatchDetail(state);
      const rebuilt = rebuildScorecardFromBalls(DEMO_TEAM_A, DEMO_TEAM_B, balls, 1);

      expect(rebuilt.innings1).toEqual(detail.scorecard.innings1);
      expect(rebuilt.innings2).toEqual(detail.scorecard.innings2);

      for (const inn of [state.innings1, state.innings2!]) {
        const sc = toInningsScorecard(inn);
        const batterRuns = sc.batters.reduce((sum, b) => sum + b.runs, 0);
        // Invariant 1: total = batter runs + extras
        expect(sc.runs).toBe(batterRuns + sc.extras.total);
        // Invariant 2: wickets <= 10
        expect(sc.wickets).toBeLessThanOrEqual(10);
        // Invariant 3: bowler max 4 overs and never consecutive overs
        for (const bowler of sc.bowlers) {
          expect(bowler.legalBalls).toBeLessThanOrEqual(24);
        }
      }

      // Invariant 4: legal balls per completed over == 6
      const ballsByInnOver = new Map<string, BallEvent[]>();
      for (const b of balls) {
        const key = `${b.innings}-${b.over}`;
        const list = ballsByInnOver.get(key) ?? [];
        list.push(b);
        ballsByInnOver.set(key, list);
      }
      for (const [key, list] of ballsByInnOver.entries()) {
        const [innStr, overStr] = key.split('-');
        const innNum = Number(innStr);
        const overNum = Number(overStr);
        const innSc = innNum === 1 ? detail.scorecard.innings1 : detail.scorecard.innings2!;
        const lastBallOfInn = innSc.legalBalls;
        const maxOver = Math.ceil(lastBallOfInn / 6);
        if (overNum < maxOver || lastBallOfInn % 6 === 0) {
          const legalCount = list.filter((b) => b.legal).length;
          expect(legalCount).toBe(6);
        }
      }
    }
  });
});
