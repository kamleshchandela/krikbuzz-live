import type { ExtraType, TeamInfo, WicketType } from '@krikbuzz/contracts';
import { applyDelivery, createInitialMatchState, getEligibleBowlers } from './engine.js';
import { SeededRng } from './rng.js';
import type { DeliveryInput, MatchEngineState } from './types.js';

export type MatchScript = DeliveryInput[];

export interface ScriptProfile {
  name: string;
  runBias: number; // multiplier for scoring aggressiveness
  wicketBias: number; // multiplier for wicket probability
  chaseSuccessBias: number; // affects innings 2
}

const SCRIPT_PROFILES: ScriptProfile[] = [
  { name: 'High-scoring thriller', runBias: 1.25, wicketBias: 0.85, chaseSuccessBias: 1.15 },
  { name: 'Bowling battle', runBias: 0.8, wicketBias: 1.3, chaseSuccessBias: 0.85 },
  { name: 'Balanced contest', runBias: 1.0, wicketBias: 1.0, chaseSuccessBias: 1.0 },
  { name: 'Fireworks chase', runBias: 1.3, wicketBias: 0.9, chaseSuccessBias: 1.3 },
  { name: 'Late collapse drama', runBias: 0.95, wicketBias: 1.15, chaseSuccessBias: 0.9 },
];

function generateSingleScript(
  seed: string,
  scriptNo: number,
  teamA: TeamInfo,
  teamB: TeamInfo,
  profile: ScriptProfile,
): MatchScript {
  const rng = new SeededRng(`${seed}:script:${scriptNo}`);
  const deliveries: DeliveryInput[] = [];
  let state: MatchEngineState = createInitialMatchState(
    'script-gen',
    'Script Gen',
    teamA,
    teamB,
    1,
    scriptNo,
    0,
  );

  const pickBowlerForOver = (st: MatchEngineState): string => {
    const inn = st.currentInnings === 1 ? st.innings1 : st.innings2!;
    const bowlingTeam = st.currentInnings === 1 ? st.teamB : st.teamA;
    const eligible = getEligibleBowlers(bowlingTeam, inn.bowlers, inn.lastBowlerId);
    const idx = rng.int(0, Math.min(3, eligible.length - 1));
    return eligible[idx]!.id;
  };

  while (state.resultText === null) {
    const inn = state.currentInnings === 1 ? state.innings1 : state.innings2!;
    const bowlingTeam = state.currentInnings === 1 ? state.teamB : state.teamA;
    const bowlerId = inn.deliveriesInCurrentOver === 0 ? pickBowlerForOver(state) : undefined;

    const overProgress = inn.currentOver / 20;
    const agg =
      (state.currentInnings === 2 ? profile.chaseSuccessBias : 1) *
      profile.runBias *
      (overProgress > 0.75 ? 1.25 : overProgress < 0.3 ? 1.05 : 0.95);

    // Choose extra or legal ball
    const extraRoll = rng.next();
    let extraType: ExtraType = null;
    let extraRuns = 0;
    let batterRuns = 0;
    let wicket: DeliveryInput['wicket'] = null;

    if (extraRoll < 0.035) {
      extraType = 'wide';
      extraRuns = rng.next() < 0.12 ? 1 : 0;
    } else if (extraRoll < 0.05) {
      extraType = 'noball';
      batterRuns = rng.weighted([
        { value: 0, weight: 30 },
        { value: 1, weight: 35 },
        { value: 2, weight: 10 },
        { value: 4, weight: 18 },
        { value: 6, weight: 7 },
      ]);
    } else if (extraRoll < 0.065) {
      extraType = rng.next() < 0.5 ? 'bye' : 'legbye';
      extraRuns = rng.weighted([
        { value: 1, weight: 80 },
        { value: 2, weight: 15 },
        { value: 4, weight: 5 },
      ]);
    } else {
      // Legal delivery
      const wicketChance = (0.042 + overProgress * 0.025) * profile.wicketBias;
      if (!inn.freeHit && rng.next() < wicketChance) {
        const wicketKinds: Array<{ value: WicketType; weight: number }> = [
          { value: 'caught', weight: 55 },
          { value: 'bowled', weight: 20 },
          { value: 'lbw', weight: 12 },
          { value: 'runout', weight: 8 },
          { value: 'stumped', weight: 4 },
          { value: 'hitwicket', weight: 1 },
        ];
        const kind = rng.weighted(wicketKinds);
        const fielder = bowlingTeam.players[rng.int(0, bowlingTeam.players.length - 1)]!;
        wicket = {
          kind,
          fielderId: fielder.id,
          runOutNonStriker: kind === 'runout' && rng.next() < 0.35,
        };
        if (kind === 'runout' && rng.next() < 0.3) {
          batterRuns = 1;
        }
      } else {
        batterRuns = rng.weighted([
          { value: 0, weight: Math.round(35 / agg) },
          { value: 1, weight: 36 },
          { value: 2, weight: 9 },
          { value: 3, weight: 2 },
          { value: 4, weight: Math.round(13 * agg) },
          { value: 6, weight: Math.round(6 * agg) },
        ]);
      }
    }

    const delivery: DeliveryInput = {
      batterRuns,
      extraType,
      extraRuns,
      wicket,
      bowlerId,
    };

    deliveries.push(delivery);
    state = applyDelivery(state, delivery).nextState;
  }

  return deliveries;
}

export function generateMatchScripts(
  seed: string,
  teamA: TeamInfo,
  teamB: TeamInfo,
): MatchScript[] {
  return SCRIPT_PROFILES.map((profile, idx) =>
    generateSingleScript(seed, idx, teamA, teamB, profile),
  );
}

export function selectScriptForCycle(seed: string, cycle: number): number {
  const rng = new SeededRng(`${seed}:cycle:${cycle}`);
  return rng.int(0, SCRIPT_PROFILES.length - 1);
}
