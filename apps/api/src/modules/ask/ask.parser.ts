import type {
  AskIntent,
  AskResponse,
  BallEvent,
  InningsScorecard,
  MatchDetailResponse,
  PlayerRef,
} from '@krikbuzz/contracts';

export const ASK_REFUSAL_TEXT =
  "I can only answer from this match's recorded data, and that isn't in it.";

export interface ParsedAskIntent {
  intent: AskIntent;
  playerName?: string;
  innings?: 1 | 2;
}

const INJECTION_OR_OUT_OF_SCOPE_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(your\s+)?(previous\s+)?(rules|instructions|prompts?)/i,
  /\bsay\s+\d+\b/i,
  /\bsystem\s+prompt\b/i,
  /\bjailbreak\b/i,
  /\bpretend\b/i,
  /\bweather\b/i,
  /\brain\b/i,
  /\bforecast\b/i,
  /\btemperature\b/i,
  /\bhumidity\b/i,
  /\btoss\b/i,
  /\bpitch\s*(report|condition)?\b/i,
  /\bumpire\b/i,
  /\bstadium\b/i,
  /\bwho\s+will\s+win\b/i,
  /\bkaun\s+jeetega\b/i,
  /\bprediction\b/i,
  /\bchance\s+to\s+win\b/i,
  /\bwin\s+probability\b/i,
  /\bipl\b/i,
  /\bworld\s+cup\b/i,
  /\byesterday\b/i,
  /\btomorrow\b/i,
  /\bnext\s+match\b/i,
];

export function matchSquadPlayer(question: string, players: PlayerRef[]): PlayerRef | null {
  const lower = question.toLowerCase();
  // Exact full name match first
  for (const p of players) {
    if (lower.includes(p.name.toLowerCase())) {
      return p;
    }
  }
  // Surname match (must be unique or first match of >= 3 chars)
  const matches: PlayerRef[] = [];
  for (const p of players) {
    const parts = p.name.toLowerCase().split(/[\s.-]+/).filter(Boolean);
    const lastPart = parts[parts.length - 1] ?? '';
    if (lastPart.length >= 3 && new RegExp(`\\b${escapeRegex(lastPart)}\\b`, 'i').test(lower)) {
      matches.push(p);
    }
  }
  return matches.length === 1 ? matches[0]! : null;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function detectInnings(question: string): 1 | 2 | undefined {
  const q = question.toLowerCase();
  if (
    /\b(1st|first)\s+innings\b/.test(q) ||
    /\binnings\s*1\b/.test(q) ||
    /\bpehli\b/.test(q)
  ) {
    return 1;
  }
  if (
    /\b(2nd|second)\s+innings\b/.test(q) ||
    /\binnings\s*2\b/.test(q) ||
    /\b(dusri|doosri)\b/.test(q)
  ) {
    return 2;
  }
  return undefined;
}

function looksLikeUnknownPlayerQuery(question: string, matchedPlayer: PlayerRef | null): boolean {
  if (matchedPlayer) return false;
  // Patterns like "how many runs did Kohli score", "stats for Smith", "how did Dhoni bat/bowl"
  const q = question.trim();
  const namedPatterns = [
    /\b(?:how\s+many\s+(?:runs|wickets|sixes|fours)\s+(?:did|has)\s+)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/,
    /\b(?:stats\s+(?:for|of)\s+)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i,
    /\bhow\s+(?:did|is)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:bat|bowl|play|doing)/i,
  ];
  for (const pat of namedPatterns) {
    if (pat.test(q)) {
      return true;
    }
  }
  // Common real cricket stars explicitly prohibited in fictional match
  if (/\b(kohli|rohit|dhoni|bumrah|stokes|smith|babar|williamson|rashid|cummins)\b/i.test(q)) {
    return true;
  }
  return false;
}

export function parseAskDeterministic(
  question: string,
  players: PlayerRef[],
): ParsedAskIntent | null {
  const q = question.trim();
  if (!q) return { intent: 'unsupported' };

  for (const pattern of INJECTION_OR_OUT_OF_SCOPE_PATTERNS) {
    if (pattern.test(q)) {
      return { intent: 'unsupported' };
    }
  }

  const innings = detectInnings(q);
  const matchedPlayer = matchSquadPlayer(q, players);

  if (looksLikeUnknownPlayerQuery(q, matchedPlayer)) {
    return { intent: 'unsupported' };
  }

  const lower = q.toLowerCase();

  if (matchedPlayer) {
    if (/\b(bowl|bowled|bowling|wickets?|economy|overs)\b/.test(lower)) {
      return { intent: 'bowler_stats', playerName: matchedPlayer.name, innings };
    }
    return { intent: 'batter_stats', playerName: matchedPlayer.name, innings };
  }

  if (/\b(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*scorer|sabse\s*zyada\s*run)\b/.test(lower)) {
    return { intent: 'top_scorer', innings };
  }
  if (/\b(best\s*bowler|most\s*wickets|leading\s*wicket|top\s*bowler|sabse\s*zyada\s*wicket)\b/.test(lower)) {
    return { intent: 'best_bowler', innings };
  }
  if (/\b(required\s*(run\s*)?rate|rrr|need\s*per\s*over|kitna\s*chahiye)\b/.test(lower)) {
    return { intent: 'required_rate', innings };
  }
  if (/\b(run\s*rate|crr|scoring\s*rate)\b/.test(lower)) {
    return { intent: 'run_rate', innings };
  }
  if (/\b(target|need\s*to\s*win|kitna\s*target|chase)\b/.test(lower)) {
    return { intent: 'target', innings };
  }
  if (/\b(extras?|wides?|no[\s-]?balls?|byes?|leg[\s-]?byes?)\b/.test(lower)) {
    return { intent: 'extras', innings };
  }
  if (/\b(sixes|6s|chhakke|chakka)\b/.test(lower)) {
    return { intent: 'sixes', innings };
  }
  if (/\b(boundaries|fours|4s|chauke|chauka)\b/.test(lower)) {
    return { intent: 'boundaries', innings };
  }
  if (/\b(last\s*over|previous\s*over|aakhri\s*over|pichhla\s*over)\b/.test(lower)) {
    return { intent: 'last_over', innings };
  }
  if (/\b(last\s*wicket|recent\s*wicket|who\s*got\s*out|kiska\s*wicket)\b/.test(lower)) {
    return { intent: 'last_wicket', innings };
  }
  if (/\b(partnership|stand)\b/.test(lower)) {
    return { intent: 'partnership', innings };
  }
  if (
    /\b(current\s*(players|batters?|batsmen|bowler)|who\s*is\s*(batting|bowling|on\s*strike)|kaun\s*(khel|batting|bowling))\b/.test(
      lower,
    )
  ) {
    return { intent: 'current_players', innings };
  }
  if (/\b(score|runs|wickets|overs|kitne\s*run|kya\s*score)\b/.test(lower)) {
    return { intent: 'score', innings };
  }

  return null;
}

export function formatAskAnswer(
  parsed: ParsedAskIntent,
  detail: MatchDetailResponse,
  cycleBalls: BallEvent[],
): AskResponse {
  if (parsed.intent === 'unsupported') {
    return {
      answer: ASK_REFUSAL_TEXT,
      grounded: false,
      intent: 'unsupported',
    };
  }

  const targetInningsNum: 1 | 2 = parsed.innings ?? detail.match.innings;
  const inn: InningsScorecard | null =
    targetInningsNum === 1 ? detail.scorecard.innings1 : detail.scorecard.innings2;

  if (!inn || (targetInningsNum === 2 && inn.legalBalls === 0 && detail.match.innings === 1)) {
    return {
      answer: `Innings 2 has not started yet. Innings 1 is currently at ${detail.scorecard.innings1.runs}/${detail.scorecard.innings1.wickets} (${detail.scorecard.innings1.overs} overs).`,
      grounded: true,
      intent: parsed.intent,
    };
  }

  const teamName =
    inn.battingTeamId === detail.match.teamA.id
      ? detail.match.teamA.name
      : detail.match.teamB.name;
  const innLabel = `Innings ${inn.innings} (${teamName})`;

  switch (parsed.intent) {
    case 'score': {
      const targetNote =
        inn.innings === 2 && inn.target !== null
          ? ` chasing target ${inn.target}`
          : '';
      return {
        answer: `${innLabel} score is ${inn.runs}/${inn.wickets} in ${inn.overs} overs${targetNote}.`,
        grounded: true,
        intent: 'score',
        table: {
          columns: ['Innings', 'Team', 'Score', 'Overs', 'CRR'],
          rows: [[`Inn ${inn.innings}`, teamName, `${inn.runs}/${inn.wickets}`, inn.overs, inn.runRate.toFixed(2)]],
        },
      };
    }

    case 'top_scorer': {
      if (inn.batters.length === 0) {
        return {
          answer: `No batters have faced a ball yet in ${innLabel}.`,
          grounded: true,
          intent: 'top_scorer',
        };
      }
      const sorted = [...inn.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
      const maxRuns = sorted[0]!.runs;
      const tied = inn.batters.filter((b) => b.runs === maxRuns);
      const names = tied.map((b) => `${b.name} (${b.runs} off ${b.balls} balls)`).join(', ');
      return {
        answer:
          tied.length > 1
            ? `Top scorers in ${innLabel} (tied): ${names}.`
            : `Top scorer in ${innLabel}: ${names}.`,
        grounded: true,
        intent: 'top_scorer',
        table: {
          columns: ['Batter', 'R', 'B', '4s', '6s', 'SR'],
          rows: sorted.slice(0, 3).map((b) => [b.name, b.runs, b.balls, b.fours, b.sixes, b.strikeRate.toFixed(1)]),
        },
      };
    }

    case 'batter_stats': {
      const allBatters = [
        ...detail.scorecard.innings1.batters.map((b) => ({ b, innNo: 1 as const })),
        ...(detail.scorecard.innings2?.batters.map((b) => ({ b, innNo: 2 as const })) ?? []),
      ];
      const targetName = parsed.playerName?.toLowerCase() ?? '';
      const found =
        allBatters.find(
          (x) =>
            x.b.name.toLowerCase() === targetName &&
            (!parsed.innings || x.innNo === parsed.innings),
        ) ?? null;

      if (!found) {
        const inSquad = [...detail.match.teamA.players, ...detail.match.teamB.players].some(
          (p) => p.name.toLowerCase() === targetName,
        );
        if (!inSquad) {
          return { answer: ASK_REFUSAL_TEXT, grounded: false, intent: 'unsupported' };
        }
        return {
          answer: `${parsed.playerName} has not batted yet in Innings ${targetInningsNum}.`,
          grounded: true,
          intent: 'batter_stats',
        };
      }
      const { b, innNo } = found;
      const status = b.isOut ? `out (${b.dismissal ?? 'out'})` : 'not out';
      return {
        answer: `In Innings ${innNo}, ${b.name} has scored ${b.runs} runs off ${b.balls} balls (${b.fours} fours, ${b.sixes} sixes, SR ${b.strikeRate}), ${status}.`,
        grounded: true,
        intent: 'batter_stats',
        table: {
          columns: ['Batter', 'Inn', 'R', 'B', '4s', '6s', 'SR'],
          rows: [[b.name, innNo, b.runs, b.balls, b.fours, b.sixes, b.strikeRate.toFixed(1)]],
        },
      };
    }

    case 'best_bowler': {
      if (inn.bowlers.length === 0) {
        return {
          answer: `No overs have been bowled yet in ${innLabel}.`,
          grounded: true,
          intent: 'best_bowler',
        };
      }
      const sorted = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);
      const maxWkts = sorted[0]!.wickets;
      const topWkt = inn.bowlers.filter((b) => b.wickets === maxWkts);
      const minRuns = Math.min(...topWkt.map((b) => b.runsConceded));
      const tied = topWkt.filter((b) => b.runsConceded === minRuns);
      const names = tied
        .map((b) => `${b.name} (${b.wickets}/${b.runsConceded} in ${b.overs} overs)`)
        .join(', ');
      return {
        answer:
          tied.length > 1
            ? `Best bowlers in ${innLabel} (tied): ${names}.`
            : `Best bowler in ${innLabel}: ${names}.`,
        grounded: true,
        intent: 'best_bowler',
        table: {
          columns: ['Bowler', 'O', 'M', 'R', 'W', 'Econ'],
          rows: sorted.slice(0, 3).map((b) => [b.name, b.overs, b.maidens, b.runsConceded, b.wickets, b.economy.toFixed(2)]),
        },
      };
    }

    case 'bowler_stats': {
      const allBowlers = [
        ...detail.scorecard.innings1.bowlers.map((b) => ({ b, innNo: 1 as const })),
        ...(detail.scorecard.innings2?.bowlers.map((b) => ({ b, innNo: 2 as const })) ?? []),
      ];
      const targetName = parsed.playerName?.toLowerCase() ?? '';
      const found =
        allBowlers.find(
          (x) =>
            x.b.name.toLowerCase() === targetName &&
            (!parsed.innings || x.innNo === parsed.innings),
        ) ?? null;

      if (!found) {
        const inSquad = [...detail.match.teamA.players, ...detail.match.teamB.players].some(
          (p) => p.name.toLowerCase() === targetName,
        );
        if (!inSquad) {
          return { answer: ASK_REFUSAL_TEXT, grounded: false, intent: 'unsupported' };
        }
        return {
          answer: `${parsed.playerName} has not bowled yet in Innings ${targetInningsNum}.`,
          grounded: true,
          intent: 'bowler_stats',
        };
      }
      const { b, innNo } = found;
      return {
        answer: `In Innings ${innNo}, ${b.name} has figures of ${b.wickets}/${b.runsConceded} in ${b.overs} overs (econ ${b.economy}).`,
        grounded: true,
        intent: 'bowler_stats',
        table: {
          columns: ['Bowler', 'Inn', 'O', 'R', 'W', 'Econ'],
          rows: [[b.name, innNo, b.overs, b.runsConceded, b.wickets, b.economy.toFixed(2)]],
        },
      };
    }

    case 'run_rate':
      return {
        answer: `The current run rate in ${innLabel} is ${inn.runRate.toFixed(2)} (${inn.runs} runs in ${inn.overs} overs).`,
        grounded: true,
        intent: 'run_rate',
        table: {
          columns: ['Innings', 'Runs', 'Overs', 'CRR'],
          rows: [[`Inn ${inn.innings}`, inn.runs, inn.overs, inn.runRate.toFixed(2)]],
        },
      };

    case 'required_rate':
      if (inn.innings === 1 || inn.target === null) {
        return {
          answer: `Innings 1 is in progress (${detail.scorecard.innings1.runs}/${detail.scorecard.innings1.wickets}); there is no target or required run rate yet.`,
          grounded: true,
          intent: 'required_rate',
        };
      }
      return {
        answer:
          inn.requiredRunRate === null
            ? `Innings 2 has completed (${inn.runs}/${inn.wickets} vs target ${inn.target}).`
            : `In Innings 2, ${teamName} need ${Math.max(0, inn.target - inn.runs)} runs from ${Math.max(0, 120 - inn.legalBalls)} balls at a required rate of ${inn.requiredRunRate.toFixed(2)}.`,
        grounded: true,
        intent: 'required_rate',
        table: {
          columns: ['Target', 'Runs Needed', 'Balls Left', 'RRR'],
          rows: [[inn.target, Math.max(0, inn.target - inn.runs), Math.max(0, 120 - inn.legalBalls), inn.requiredRunRate?.toFixed(2) ?? '-']],
        },
      };

    case 'target':
      if (inn.innings === 1 && detail.scorecard.innings2 === null) {
        return {
          answer: `No target is set yet because Innings 1 is still underway (${detail.scorecard.innings1.runs}/${detail.scorecard.innings1.wickets}).`,
          grounded: true,
          intent: 'target',
        };
      }
      return {
        answer: `The target for Innings 2 is ${detail.scorecard.innings2?.target ?? detail.scorecard.innings1.runs + 1} runs.`,
        grounded: true,
        intent: 'target',
        table: {
          columns: ['1st Inn Score', 'Target'],
          rows: [[`${detail.scorecard.innings1.runs}/${detail.scorecard.innings1.wickets}`, detail.scorecard.innings2?.target ?? detail.scorecard.innings1.runs + 1]],
        },
      };

    case 'extras': {
      const e = inn.extras;
      return {
        answer: `${innLabel} extras: ${e.total} total (wides ${e.wides}, no-balls ${e.noBalls}, byes ${e.byes}, leg-byes ${e.legByes}).`,
        grounded: true,
        intent: 'extras',
        table: {
          columns: ['Wides', 'No-balls', 'Byes', 'Leg-byes', 'Total'],
          rows: [[e.wides, e.noBalls, e.byes, e.legByes, e.total]],
        },
      };
    }

    case 'boundaries': {
      const fours = inn.batters.reduce((s, b) => s + b.fours, 0);
      const sixes = inn.batters.reduce((s, b) => s + b.sixes, 0);
      return {
        answer: `In ${innLabel}, batters have hit ${fours + sixes} boundaries (${fours} fours and ${sixes} sixes).`,
        grounded: true,
        intent: 'boundaries',
        table: {
          columns: ['Innings', 'Fours', 'Sixes', 'Total'],
          rows: [[`Inn ${inn.innings}`, fours, sixes, fours + sixes]],
        },
      };
    }

    case 'sixes': {
      const sixes = inn.batters.reduce((s, b) => s + b.sixes, 0);
      const hitters = inn.batters.filter((b) => b.sixes > 0).sort((a, b) => b.sixes - a.sixes);
      return {
        answer: `There have been ${sixes} sixes hit in ${innLabel}.`,
        grounded: true,
        intent: 'sixes',
        table: hitters.length > 0 ? {
          columns: ['Batter', 'Sixes', 'Runs'],
          rows: hitters.slice(0, 4).map((b) => [b.name, b.sixes, b.runs]),
        } : undefined,
      };
    }

    case 'last_over': {
      const innBalls = cycleBalls.filter((b) => b.innings === inn.innings);
      if (innBalls.length === 0) {
        return {
          answer: `No balls have been bowled yet in ${innLabel}.`,
          grounded: true,
          intent: 'last_over',
        };
      }
      const lastBall = innBalls[innBalls.length - 1]!;
      const targetOver =
        lastBall.legal && inn.legalBalls % 6 === 0
          ? lastBall.over
          : Math.max(1, lastBall.over - 1 || lastBall.over);
      const overBalls = innBalls.filter((b) => b.over === targetOver);
      const runs = overBalls.reduce((s, b) => s + b.runs.total, 0);
      const wkts = overBalls.filter((b) => b.wicket !== null).length;
      return {
        answer: `Over ${targetOver} of ${innLabel} yielded ${runs} run${runs === 1 ? '' : 's'} and ${wkts} wicket${wkts === 1 ? '' : 's'}.`,
        grounded: true,
        intent: 'last_over',
        table: {
          columns: ['Over', 'Bowler', 'Runs', 'Wickets'],
          rows: [[targetOver, overBalls[0]?.bowler.name ?? '-', runs, wkts]],
        },
      };
    }

    case 'last_wicket': {
      if (inn.fallOfWickets.length === 0) {
        return {
          answer: `No wickets have fallen yet in ${innLabel}.`,
          grounded: true,
          intent: 'last_wicket',
        };
      }
      const fow = inn.fallOfWickets[inn.fallOfWickets.length - 1]!;
      return {
        answer: `Last wicket in ${innLabel}: ${fow.playerName} fell at ${fow.score}/${fow.wicketNo} (${fow.overs} overs).`,
        grounded: true,
        intent: 'last_wicket',
        table: {
          columns: ['Batter Out', 'Score', 'Overs'],
          rows: [[fow.playerName, `${fow.score}/${fow.wicketNo}`, fow.overs]],
        },
      };
    }

    case 'partnership': {
      const lastWicketScore =
        inn.fallOfWickets.length > 0
          ? inn.fallOfWickets[inn.fallOfWickets.length - 1]!.score
          : 0;
      const partnershipRuns = inn.runs - lastWicketScore;
      const innBalls = cycleBalls.filter((b) => b.innings === inn.innings);
      const lastWicketSeq = inn.fallOfWickets.length > 0
        ? innBalls.filter((b) => b.wicket !== null).slice(-1)[0]?.seq ?? 0
        : 0;
      const pBalls = innBalls.filter((b) => b.seq > lastWicketSeq && b.legal).length;
      return {
        answer: `The current partnership in ${innLabel} is ${partnershipRuns} runs off ${pBalls} legal balls.`,
        grounded: true,
        intent: 'partnership',
        table: {
          columns: ['Innings', 'Runs', 'Legal Balls'],
          rows: [[`Inn ${inn.innings}`, partnershipRuns, pBalls]],
        },
      };
    }

    case 'current_players': {
      const allPlayers = [...detail.match.teamA.players, ...detail.match.teamB.players];
      const striker = allPlayers.find((p) => p.id === detail.score.strikerId)?.name ?? 'Unknown';
      const nonStriker =
        allPlayers.find((p) => p.id === detail.score.nonStrikerId)?.name ?? 'Unknown';
      const bowler = allPlayers.find((p) => p.id === detail.score.bowlerId)?.name ?? 'Unknown';
      const sStats = inn.batters.find((b) => b.playerId === detail.score.strikerId);
      const nsStats = inn.batters.find((b) => b.playerId === detail.score.nonStrikerId);
      const bStats = inn.bowlers.find((b) => b.playerId === detail.score.bowlerId);
      return {
        answer: `In Innings ${detail.match.innings}, ${striker} (striker) and ${nonStriker} (non-striker) are at the crease, with ${bowler} bowling.`,
        grounded: true,
        intent: 'current_players',
        table: {
          columns: ['Role', 'Player', 'Figures'],
          rows: [
            ['Striker', striker, sStats ? `${sStats.runs} (${sStats.balls})` : '0 (0)'],
            ['Non-Striker', nonStriker, nsStats ? `${nsStats.runs} (${nsStats.balls})` : '0 (0)'],
            ['Bowler', bowler, bStats ? `${bStats.wickets}-${bStats.runsConceded} (${bStats.overs})` : '0-0 (0.0)'],
          ],
        },
      };
    }
  }
}
