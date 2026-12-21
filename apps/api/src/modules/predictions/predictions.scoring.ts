import type { PredictionBucket } from '@krikbuzz/contracts';

const BUCKET_INDEX: Record<PredictionBucket, number> = {
  '0-5': 0,
  '6-10': 1,
  '11+': 2,
};

export function runsToBucket(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePredictionBucket(
  predicted: PredictionBucket,
  actualRuns: number,
): { points: number; isCorrect: boolean } {
  const actualBucket = runsToBucket(actualRuns);
  const diff = Math.abs(BUCKET_INDEX[predicted] - BUCKET_INDEX[actualBucket]);
  if (diff === 0) return { points: 10, isCorrect: true };
  if (diff === 1) return { points: 3, isCorrect: false };
  return { points: 0, isCorrect: false };
}
