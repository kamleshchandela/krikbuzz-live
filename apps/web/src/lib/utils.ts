export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function formatTimeAgo(iso: string): string {
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diff < 5) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  const mins = Math.floor(diff / 60);
  if (mins < 60) return `${mins}m ago`;
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatBallChipLabel(ball: {
  extraType: 'wide' | 'noball' | 'bye' | 'legbye' | null;
  wicket: unknown;
  runs: { batter: number; total: number };
}): { short: string; aria: string; tone: 'dot' | 'run' | 'boundary' | 'wicket' | 'extra' } {
  if (ball.wicket) {
    return { short: 'W', aria: 'Wicket', tone: 'wicket' };
  }
  if (ball.extraType === 'wide') {
    return {
      short: ball.runs.total > 1 ? `Wd+${ball.runs.total - 1}` : 'Wd',
      aria: `${ball.runs.total} wide${ball.runs.total > 1 ? 's' : ''}`,
      tone: 'extra',
    };
  }
  if (ball.extraType === 'noball') {
    return {
      short: ball.runs.batter > 0 ? `Nb+${ball.runs.batter}` : 'Nb',
      aria: `No ball${ball.runs.batter > 0 ? ` plus ${ball.runs.batter}` : ''}`,
      tone: 'extra',
    };
  }
  if (ball.extraType === 'bye') {
    return { short: `B${ball.runs.total}`, aria: `${ball.runs.total} bye`, tone: 'extra' };
  }
  if (ball.extraType === 'legbye') {
    return { short: `Lb${ball.runs.total}`, aria: `${ball.runs.total} leg bye`, tone: 'extra' };
  }
  if (ball.runs.batter === 4) {
    return { short: '4', aria: 'Four runs', tone: 'boundary' };
  }
  if (ball.runs.batter === 6) {
    return { short: '6', aria: 'Six runs', tone: 'boundary' };
  }
  if (ball.runs.total === 0) {
    return { short: '0', aria: 'Dot ball', tone: 'dot' };
  }
  return {
    short: String(ball.runs.total),
    aria: `${ball.runs.total} run${ball.runs.total > 1 ? 's' : ''}`,
    tone: 'run',
  };
}
