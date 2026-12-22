import { describe, expect, it } from 'vitest';
import { checkLayer1Moderation } from './moderation.service.js';

describe('chat moderation layer 1', () => {
  it('allows normal cricket banter', () => {
    expect(checkLayer1Moderation('That shot was terrible!').allowed).toBe(true);
    expect(checkLayer1Moderation('What a classic six by Rawat!').allowed).toBe(true);
    expect(checkLayer1Moderation('Bowler got smashed all over the park').allowed).toBe(true);
    expect(checkLayer1Moderation('Kya bakwas shot tha yaar, focus!').allowed).toBe(true);
    expect(checkLayer1Moderation('Nice pass and solid defence').allowed).toBe(true);
  });

  it('blocks English, Hindi, Hinglish, and Gujarati abuse including obfuscation', () => {
    expect(checkLayer1Moderation('you are a fucking idiot').allowed).toBe(false);
    expect(checkLayer1Moderation('f\u200Bu\u200Bc\u200Bk this').allowed).toBe(false);
    expect(checkLayer1Moderation('sh1t umpire').allowed).toBe(false);
    expect(checkLayer1Moderation('b e h e n c h o d').allowed).toBe(false);
    expect(checkLayer1Moderation('chuuuutiyaaa').allowed).toBe(false);
    expect(checkLayer1Moderation('tu ek number no bhadwo chhe').allowed).toBe(false);
    expect(checkLayer1Moderation('mc bc').allowed).toBe(false);
  });
});
