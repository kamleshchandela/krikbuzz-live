import { describe, expect, it } from 'vitest';
import {
  computeFactsHash,
  generateTemplateCommentary,
  validateCommentaryLine,
  type BallCommentaryFacts,
} from './commentary.service.js';

const sampleFacts: BallCommentaryFacts = {
  batter: 'A. Rawat',
  bowler: 'S. Dalvi',
  runsBatter: 4,
  runsExtra: 0,
  extraType: null,
  wicketKind: null,
  fielder: null,
  over: 7,
  ballInOver: 4,
};

const squadNames = ['A. Rawat', 'K. Menon', 'S. Dalvi', 'A. Joshi'];

describe('commentary validator and templates', () => {
  it('produces deterministic facts hashes', () => {
    const h1 = computeFactsHash(sampleFacts);
    const h2 = computeFactsHash({ ...sampleFacts });
    const h3 = computeFactsHash({ ...sampleFacts, runsBatter: 6 });
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it('validates grounded commentary and rejects hallucinated numbers or players', () => {
    expect(
      validateCommentaryLine(
        'Rawat threads the gap off Dalvi for 4!',
        sampleFacts,
        squadNames,
      ),
    ).toBe(true);

    // Rejects invented score/number
    expect(
      validateCommentaryLine(
        'Rawat hits 4 to take the score to 150!',
        sampleFacts,
        squadNames,
      ),
    ).toBe(false);

    // Rejects uninvolved squad player
    expect(
      validateCommentaryLine(
        'Rawat hits 4 while Menon watches closely.',
        sampleFacts,
        squadNames,
      ),
    ).toBe(false);

    // Rejects multiline or > 140 chars
    expect(
      validateCommentaryLine('Line one\nLine two', sampleFacts, squadNames),
    ).toBe(false);
    expect(
      validateCommentaryLine('A'.repeat(141), sampleFacts, squadNames),
    ).toBe(false);
  });

  it('generates template fallback for boundaries, wickets, and extras', () => {
    expect(generateTemplateCommentary(sampleFacts)).toContain('FOUR');
    expect(
      generateTemplateCommentary({ ...sampleFacts, runsBatter: 0, wicketKind: 'bowled' }),
    ).toContain('OUT');
    expect(
      generateTemplateCommentary({
        ...sampleFacts,
        runsBatter: 0,
        runsExtra: 1,
        extraType: 'wide',
      }),
    ).toContain('Wide');
  });
});
