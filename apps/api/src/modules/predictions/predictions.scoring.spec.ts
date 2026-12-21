import { describe, expect, it } from 'vitest';
import { runsToBucket, scorePredictionBucket } from './predictions.scoring.js';

describe('predictions scoring', () => {
  it('maps runs to exact buckets', () => {
    expect(runsToBucket(0)).toBe('0-5');
    expect(runsToBucket(5)).toBe('0-5');
    expect(runsToBucket(6)).toBe('6-10');
    expect(runsToBucket(10)).toBe('6-10');
    expect(runsToBucket(11)).toBe('11+');
    expect(runsToBucket(24)).toBe('11+');
  });

  it('awards 10 for exact, 3 for adjacent, and 0 for two buckets away', () => {
    expect(scorePredictionBucket('0-5', 4)).toEqual({ points: 10, isCorrect: true });
    expect(scorePredictionBucket('0-5', 8)).toEqual({ points: 3, isCorrect: false });
    expect(scorePredictionBucket('0-5', 14)).toEqual({ points: 0, isCorrect: false });

    expect(scorePredictionBucket('6-10', 3)).toEqual({ points: 3, isCorrect: false });
    expect(scorePredictionBucket('6-10', 9)).toEqual({ points: 10, isCorrect: true });
    expect(scorePredictionBucket('6-10', 12)).toEqual({ points: 3, isCorrect: false });

    expect(scorePredictionBucket('11+', 2)).toEqual({ points: 0, isCorrect: false });
    expect(scorePredictionBucket('11+', 7)).toEqual({ points: 3, isCorrect: false });
    expect(scorePredictionBucket('11+', 15)).toEqual({ points: 10, isCorrect: true });
  });
});
