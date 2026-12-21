import type {
  BallEvent,
  BatterScorecardEntry,
  BowlerScorecardEntry,
  InningsScorecard,
  MatchDetailResponse,
  MatchSummary,
  PlayerRef,
  TeamInfo,
  WicketInfo,
  WindowSlot,
} from '@krikbuzz/contracts';
import type {
  ApplyDeliveryResult,
  DeliveryInput,
  InningsInternalState,
  MatchEngineState,
} from './types.js';

export function formatOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

export function computeRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function computeRequiredRunRate(
  target: number | null,
  runs: number,
  legalBalls: number,
): number | null {
  if (target === null) return null;
  const runsNeeded = Math.max(0, target - runs);
  if (runsNeeded === 0) return 0;
  const ballsRemaining = Math.max(0, 120 - legalBalls);
  if (ballsRemaining === 0) return null;
  return Number(((runsNeeded * 6) / ballsRemaining).toFixed(2));
}

export function getEligibleBowlers(
  bowlingTeam: TeamInfo,
  bowlers: Record<string, BowlerScorecardEntry>,
  lastBowlerId: string | null,
): PlayerRef[] {
  // Prefer bowlers & allrounders (indices 4..10) first, fallback to anyone with < 4 overs
  const ordered = [...bowlingTeam.players].reverse();
  const eligible = ordered.filter((p) => {
    if (p.id === lastBowlerId) return false;
    const stats = bowlers[p.id];
    const legal = stats ? stats.legalBalls : 0;
    return legal < 24;
  });
  if (eligible.length > 0) return eligible;
  // Extreme edge fallback (should never happen with 11 players)
  return ordered.filter((p) => p.id !== lastBowlerId);
}

function createBatterEntry(player: PlayerRef, battingOrder: number): BatterScorecardEntry {
  return {
    playerId: player.id,
    name: player.name,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
    isOut: false,
    dismissal: null,
    battingOrder,
  };
}

function createBowlerEntry(player: PlayerRef): BowlerScorecardEntry {
  return {
    playerId: player.id,
    name: player.name,
    overs: '0.0',
    legalBalls: 0,
    maidens: 0,
    runsConceded: 0,
    wickets: 0,
    economy: 0,
    wides: 0,
    noBalls: 0,
  };
}

function createInitialInnings(
  innings: 1 | 2,
  battingTeam: TeamInfo,
  bowlingTeam: TeamInfo,
  target: number | null,
): InningsInternalState {
  const opener1 = battingTeam.players[0]!;
  const opener2 = battingTeam.players[1]!;
  const firstBowler = bowlingTeam.players[bowlingTeam.players.length - 1]!;

  return {
    innings,
    battingTeamId: battingTeam.id,
    bowlingTeamId: bowlingTeam.id,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    currentOver: 1,
    deliveriesInCurrentOver: 0,
    legalBallsInCurrentOver: 0,
    currentOverRuns: 0,
    freeHit: false,
    strikerId: opener1.id,
    nonStrikerId: opener2.id,
    bowlerId: firstBowler.id,
    lastBowlerId: null,
    nextBatterIndex: 2,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    batters: {
      [opener1.id]: createBatterEntry(opener1, 1),
      [opener2.id]: createBatterEntry(opener2, 2),
    },
    bowlers: {
      [firstBowler.id]: createBowlerEntry(firstBowler),
    },
    fallOfWickets: [],
    completed: false,
    target,
  };
}

export function createInitialMatchState(
  matchId: string,
  title: string,
  teamA: TeamInfo,
  teamB: TeamInfo,
  cycle = 1,
  scriptNo = 0,
  lastSeq = 0,
): MatchEngineState {
  const innings1 = createInitialInnings(1, teamA, teamB, null);
  return {
    matchId,
    title,
    teamA,
    teamB,
    cycle,
    scriptNo,
    ballIndex: 0,
    lastSeq,
    currentInnings: 1,
    innings1,
    innings2: null,
    resultText: null,
    lockedSlot: null,
    openSlot: { cycle, innings: 1, over: 1 },
  };
}

function nextWindowAfter(cycle: number, innings: 1 | 2, over: number): WindowSlot {
  if (over < 20) {
    return { cycle, innings, over: over + 1 };
  }
  if (innings === 1) {
    return { cycle, innings: 2, over: 1 };
  }
  return { cycle: cycle + 1, innings: 1, over: 1 };
}

function cloneInnings(inn: InningsInternalState): InningsInternalState {
  return {
    ...inn,
    extras: { ...inn.extras },
    batters: Object.fromEntries(Object.entries(inn.batters).map(([k, v]) => [k, { ...v }])),
    bowlers: Object.fromEntries(Object.entries(inn.bowlers).map(([k, v]) => [k, { ...v }])),
    fallOfWickets: inn.fallOfWickets.map((f) => ({ ...f })),
  };
}

function findPlayer(team: TeamInfo, id: string): PlayerRef {
  const found = team.players.find((p) => p.id === id);
  if (!found) {
    throw new Error(`Player ${id} not found in team ${team.id}`);
  }
  return found;
}

export function startNextCycle(
  state: MatchEngineState,
  nextScriptNo: number,
): MatchEngineState {
  const nextCycle = state.cycle + 1;
  const fresh = createInitialMatchState(
    state.matchId,
    state.title,
    state.teamA,
    state.teamB,
    nextCycle,
    nextScriptNo,
    state.lastSeq,
  );
  fresh.lockedSlot = state.lockedSlot;
  return fresh;
}

export function applyDelivery(
  prevState: MatchEngineState,
  input: DeliveryInput,
  emittedAt = '2026-12-22T00:00:00.000Z',
): ApplyDeliveryResult {
  if (prevState.resultText !== null) {
    throw new Error('Cannot apply delivery to completed cycle; call startNextCycle first');
  }

  const state: MatchEngineState = {
    ...prevState,
    innings1: cloneInnings(prevState.innings1),
    innings2: prevState.innings2 ? cloneInnings(prevState.innings2) : null,
  };

  const inn = state.currentInnings === 1 ? state.innings1 : state.innings2!;
  const battingTeam = state.currentInnings === 1 ? state.teamA : state.teamB;
  const bowlingTeam = state.currentInnings === 1 ? state.teamB : state.teamA;

  // Set bowler if provided at the start of an over
  if (inn.deliveriesInCurrentOver === 0 && input.bowlerId) {
    if (input.bowlerId === inn.lastBowlerId) {
      throw new Error(`Bowler ${input.bowlerId} cannot bowl consecutive overs`);
    }
    const existingBowler = inn.bowlers[input.bowlerId];
    if (existingBowler && existingBowler.legalBalls >= 24) {
      throw new Error(`Bowler ${input.bowlerId} has already bowled 4 overs`);
    }
    inn.bowlerId = input.bowlerId;
    if (!inn.bowlers[inn.bowlerId]) {
      inn.bowlers[inn.bowlerId] = createBowlerEntry(findPlayer(bowlingTeam, inn.bowlerId));
    }
  } else if (!inn.bowlers[inn.bowlerId]) {
    inn.bowlers[inn.bowlerId] = createBowlerEntry(findPlayer(bowlingTeam, inn.bowlerId));
  }

  const overNumber = inn.currentOver;
  let overStarted: WindowSlot | null = null;
  if (inn.deliveriesInCurrentOver === 0) {
    overStarted = { cycle: state.cycle, innings: state.currentInnings, over: overNumber };
    state.lockedSlot = overStarted;
    state.openSlot = nextWindowAfter(state.cycle, state.currentInnings, overNumber);
  }

  inn.deliveriesInCurrentOver += 1;
  const ballInOver = inn.deliveriesInCurrentOver;

  const striker = findPlayer(battingTeam, inn.strikerId);
  const nonStriker = findPlayer(battingTeam, inn.nonStrikerId);
  const bowler = findPlayer(bowlingTeam, inn.bowlerId);

  const batterStats = inn.batters[striker.id]!;
  const bowlerStats = inn.bowlers[bowler.id]!;

  const extraType = input.extraType;
  const legal = extraType !== 'wide' && extraType !== 'noball';
  const extraRuns = input.extraRuns ?? 0;

  let runsBatter = 0;
  let runsExtras = 0;
  let bowlerRuns = 0;
  let physicalRuns = 0;

  if (extraType === 'wide') {
    runsExtras = 1 + extraRuns;
    bowlerRuns = runsExtras;
    physicalRuns = extraRuns;
    inn.extras.wides += runsExtras;
    inn.extras.total += runsExtras;
    bowlerStats.wides += 1;
  } else if (extraType === 'noball') {
    runsBatter = input.batterRuns;
    runsExtras = 1 + extraRuns;
    bowlerRuns = runsBatter + runsExtras;
    physicalRuns = runsBatter + extraRuns;
    batterStats.runs += runsBatter;
    batterStats.balls += 1;
    if (runsBatter === 4) batterStats.fours += 1;
    if (runsBatter === 6) batterStats.sixes += 1;
    inn.extras.noBalls += runsExtras;
    inn.extras.total += runsExtras;
    bowlerStats.noBalls += 1;
  } else if (extraType === 'bye') {
    runsExtras = extraRuns > 0 ? extraRuns : 1;
    physicalRuns = runsExtras;
    batterStats.balls += 1;
    inn.extras.byes += runsExtras;
    inn.extras.total += runsExtras;
  } else if (extraType === 'legbye') {
    runsExtras = extraRuns > 0 ? extraRuns : 1;
    physicalRuns = runsExtras;
    batterStats.balls += 1;
    inn.extras.legByes += runsExtras;
    inn.extras.total += runsExtras;
  } else {
    runsBatter = input.batterRuns;
    bowlerRuns = runsBatter;
    physicalRuns = runsBatter;
    batterStats.runs += runsBatter;
    batterStats.balls += 1;
    if (runsBatter === 4) batterStats.fours += 1;
    if (runsBatter === 6) batterStats.sixes += 1;
  }

  batterStats.strikeRate =
    batterStats.balls > 0 ? Number(((batterStats.runs * 100) / batterStats.balls).toFixed(2)) : 0;

  const totalRuns = runsBatter + runsExtras;
  inn.runs += totalRuns;
  inn.currentOverRuns += totalRuns;
  bowlerStats.runsConceded += bowlerRuns;

  if (legal) {
    inn.legalBalls += 1;
    inn.legalBallsInCurrentOver += 1;
    bowlerStats.legalBalls += 1;
  }
  bowlerStats.overs = formatOvers(bowlerStats.legalBalls);
  bowlerStats.economy =
    bowlerStats.legalBalls > 0
      ? Number(((bowlerStats.runsConceded * 6) / bowlerStats.legalBalls).toFixed(2))
      : 0;

  // Free hit handling: no-ball sets next delivery free hit; wide preserves existing free hit; legal delivery consumes it
  const wasFreeHit = inn.freeHit;
  if (extraType === 'noball') {
    inn.freeHit = true;
  } else if (legal) {
    inn.freeHit = false;
  }

  // Rotate strike on odd physical runs before wicket replacement
  if (physicalRuns % 2 === 1) {
    const tmp = inn.strikerId;
    inn.strikerId = inn.nonStrikerId;
    inn.nonStrikerId = tmp;
  }

  // Wicket validation and recording
  let wicketInfo: WicketInfo | null = null;
  if (input.wicket) {
    const kind = input.wicket.kind;
    const allowedOnFreeHit = kind === 'runout';
    const allowedOnWide = kind === 'runout' || kind === 'stumped';
    const allowedOnNoBall = kind === 'runout';

    const validWicket =
      (!wasFreeHit || allowedOnFreeHit) &&
      (extraType !== 'wide' || allowedOnWide) &&
      (extraType !== 'noball' || allowedOnNoBall);

    if (validWicket && inn.wickets < 10) {
      const outOnNonStriker = kind === 'runout' && Boolean(input.wicket.runOutNonStriker);
      const outId = outOnNonStriker ? inn.nonStrikerId : inn.strikerId;
      const outPlayer = findPlayer(battingTeam, outId);
      const fielder = input.wicket.fielderId
        ? findPlayer(bowlingTeam, input.wicket.fielderId)
        : null;

      let dismissalText = '';
      if (kind === 'bowled') dismissalText = `b ${bowler.name}`;
      else if (kind === 'lbw') dismissalText = `lbw b ${bowler.name}`;
      else if (kind === 'hitwicket') dismissalText = `hit wicket b ${bowler.name}`;
      else if (kind === 'caught') {
        dismissalText = fielder ? `c ${fielder.name} b ${bowler.name}` : `c & b ${bowler.name}`;
      } else if (kind === 'stumped') {
        dismissalText = fielder ? `st ${fielder.name} b ${bowler.name}` : `st b ${bowler.name}`;
      } else {
        dismissalText = fielder ? `run out (${fielder.name})` : 'run out';
      }

      inn.wickets += 1;
      const outStats = inn.batters[outId]!;
      outStats.isOut = true;
      outStats.dismissal = dismissalText;

      if (kind !== 'runout') {
        bowlerStats.wickets += 1;
      }

      inn.fallOfWickets.push({
        wicketNo: inn.wickets,
        score: inn.runs,
        overs: formatOvers(inn.legalBalls),
        playerId: outId,
        playerName: outPlayer.name,
      });

      wicketInfo = {
        kind,
        playerOutId: outId,
        playerOutName: outPlayer.name,
        fielderId: fielder?.id ?? null,
        fielderName: fielder?.name ?? null,
      };

      if (inn.wickets < 10 && inn.nextBatterIndex < battingTeam.players.length) {
        const nextBatter = battingTeam.players[inn.nextBatterIndex]!;
        inn.nextBatterIndex += 1;
        inn.batters[nextBatter.id] = createBatterEntry(nextBatter, inn.nextBatterIndex);
        if (outId === inn.strikerId) {
          inn.strikerId = nextBatter.id;
        } else {
          inn.nonStrikerId = nextBatter.id;
        }
      }
    }
  }

  state.lastSeq += 1;
  state.ballIndex += 1;

  const runRate = computeRunRate(inn.runs, inn.legalBalls);
  const ballEvent: BallEvent = {
    type: 'ball',
    seq: state.lastSeq,
    matchId: state.matchId,
    cycle: state.cycle,
    innings: state.currentInnings,
    over: overNumber,
    ballInOver,
    legal,
    batter: { id: striker.id, name: striker.name },
    nonStriker: { id: nonStriker.id, name: nonStriker.name },
    bowler: { id: bowler.id, name: bowler.name },
    runs: {
      batter: runsBatter,
      extras: runsExtras,
      total: totalRuns,
    },
    extraType,
    wicket: wicketInfo,
    score: {
      runs: inn.runs,
      wickets: inn.wickets,
      overs: formatOvers(inn.legalBalls),
      runRate,
      target: inn.target,
    },
    commentary: null,
    commentarySource: null,
    emittedAt,
  };

  // Check innings completion
  const targetReached =
    state.currentInnings === 2 && inn.target !== null && inn.runs >= inn.target;
  const allOut = inn.wickets >= 10;
  const oversCompleted = inn.legalBalls >= 120;
  const overCompletedNaturally = inn.legalBallsInCurrentOver === 6;

  let overEnded: ApplyDeliveryResult['overEnded'] = null;
  let inningsEnded: ApplyDeliveryResult['inningsEnded'] = null;
  let matchEnded: ApplyDeliveryResult['matchEnded'] = null;

  if (overCompletedNaturally || targetReached || allOut || oversCompleted) {
    if (overCompletedNaturally) {
      // Check maiden (no runs in over when 6 legal balls bowled; wides/noballs count in currentOverRuns)
      if (inn.currentOverRuns === 0) {
        bowlerStats.maidens += 1;
      }
    }

    if (overCompletedNaturally || targetReached || allOut || oversCompleted) {
      if (overCompletedNaturally || targetReached || allOut) {
        overEnded = {
          cycle: state.cycle,
          innings: state.currentInnings,
          over: overNumber,
          runs: inn.currentOverRuns,
        };
      }
    }
  }

  if (targetReached || allOut || oversCompleted) {
    inn.completed = true;
    inningsEnded = { cycle: state.cycle, innings: state.currentInnings };

    if (state.currentInnings === 1) {
      const target = inn.runs + 1;
      state.currentInnings = 2;
      state.innings2 = createInitialInnings(2, state.teamB, state.teamA, target);
      state.openSlot = { cycle: state.cycle, innings: 2, over: 1 };
    } else {
      const inn1Runs = state.innings1.runs;
      const inn2Runs = inn.runs;
      let resultText: string;
      if (inn2Runs >= (inn.target ?? inn1Runs + 1)) {
        const wicketsLeft = 10 - inn.wickets;
        resultText = `${state.teamB.name} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
      } else if (inn2Runs === inn1Runs) {
        resultText = 'Match Tied';
      } else {
        const margin = inn1Runs - inn2Runs;
        resultText = `${state.teamA.name} won by ${margin} run${margin === 1 ? '' : 's'}`;
      }
      state.resultText = resultText;
      state.openSlot = { cycle: state.cycle + 1, innings: 1, over: 1 };
      matchEnded = { cycle: state.cycle, resultText };
    }
  } else if (overCompletedNaturally) {
    // Rotate strike at end of over
    const tmp = inn.strikerId;
    inn.strikerId = inn.nonStrikerId;
    inn.nonStrikerId = tmp;

    inn.lastBowlerId = inn.bowlerId;
    inn.currentOver += 1;
    inn.legalBallsInCurrentOver = 0;
    inn.deliveriesInCurrentOver = 0;
    inn.currentOverRuns = 0;

    const eligible = getEligibleBowlers(bowlingTeam, inn.bowlers, inn.lastBowlerId);
    const nextBowler = eligible[0]!;
    inn.bowlerId = nextBowler.id;
    if (!inn.bowlers[nextBowler.id]) {
      inn.bowlers[nextBowler.id] = createBowlerEntry(nextBowler);
    }
  }

  return {
    nextState: state,
    ballEvent,
    overStarted,
    overEnded,
    inningsEnded,
    matchEnded,
  };
}

export function toInningsScorecard(inn: InningsInternalState): InningsScorecard {
  const batters = Object.values(inn.batters).sort((a, b) => a.battingOrder - b.battingOrder);
  const bowlers = Object.values(inn.bowlers).filter((b) => b.legalBalls > 0 || b.wides > 0 || b.noBalls > 0);
  return {
    innings: inn.innings,
    battingTeamId: inn.battingTeamId,
    bowlingTeamId: inn.bowlingTeamId,
    runs: inn.runs,
    wickets: inn.wickets,
    legalBalls: inn.legalBalls,
    overs: formatOvers(inn.legalBalls),
    runRate: computeRunRate(inn.runs, inn.legalBalls),
    target: inn.target,
    requiredRunRate: computeRequiredRunRate(inn.target, inn.runs, inn.legalBalls),
    extras: { ...inn.extras },
    batters,
    bowlers,
    fallOfWickets: inn.fallOfWickets,
    completed: inn.completed,
  };
}

export function toMatchDetail(state: MatchEngineState): MatchDetailResponse {
  const activeInn = state.currentInnings === 1 ? state.innings1 : state.innings2!;
  const currentScore: MatchSummary['currentScore'] = {
    runs: activeInn.runs,
    wickets: activeInn.wickets,
    overs: formatOvers(activeInn.legalBalls),
    runRate: computeRunRate(activeInn.runs, activeInn.legalBalls),
    target: activeInn.target,
    requiredRunRate: computeRequiredRunRate(activeInn.target, activeInn.runs, activeInn.legalBalls),
    battingTeamId: activeInn.battingTeamId,
    bowlingTeamId: activeInn.bowlingTeamId,
    freeHit: activeInn.freeHit,
    strikerId: activeInn.strikerId,
    nonStrikerId: activeInn.nonStrikerId,
    bowlerId: activeInn.bowlerId,
    resultText: state.resultText,
  };

  return {
    match: {
      id: state.matchId,
      title: state.title,
      status: state.resultText ? 'completed' : 'live',
      cycle: state.cycle,
      innings: state.currentInnings,
      lastSeq: state.lastSeq,
      teamA: state.teamA,
      teamB: state.teamB,
      currentScore,
    },
    score: currentScore,
    scorecard: {
      innings1: toInningsScorecard(state.innings1),
      innings2: state.innings2 ? toInningsScorecard(state.innings2) : null,
    },
    openWindow: state.openSlot,
    lockedWindow: state.lockedSlot,
  };
}

/**
 * Rebuilds an innings scorecard purely from recorded BallEvents of a given cycle.
 * Used for invariant testing and state verification.
 */
export function rebuildScorecardFromBalls(
  teamA: TeamInfo,
  teamB: TeamInfo,
  balls: BallEvent[],
  cycle: number,
): { innings1: InningsScorecard; innings2: InningsScorecard | null } {
  const cycleBalls = balls
    .filter((b) => b.cycle === cycle)
    .sort((a, b) => a.seq - b.seq);

  let state = createInitialMatchState('rebuild', 'Rebuild', teamA, teamB, cycle, 0, 0);
  for (const ball of cycleBalls) {
    const extraRuns =
      ball.extraType === 'wide' || ball.extraType === 'noball'
        ? Math.max(0, ball.runs.extras - 1)
        : ball.extraType === 'bye' || ball.extraType === 'legbye'
          ? ball.runs.extras
          : 0;

    const result = applyDelivery(
      state,
      {
        batterRuns: ball.runs.batter,
        extraType: ball.extraType,
        extraRuns,
        bowlerId: ball.bowler.id,
        wicket: ball.wicket
          ? {
              kind: ball.wicket.kind,
              fielderId: ball.wicket.fielderId ?? undefined,
              runOutNonStriker: ball.wicket.playerOutId === ball.nonStriker.id,
            }
          : null,
      },
      ball.emittedAt,
    );
    state = result.nextState;
  }

  return {
    innings1: toInningsScorecard(state.innings1),
    innings2: state.innings2 ? toInningsScorecard(state.innings2) : null,
  };
}
