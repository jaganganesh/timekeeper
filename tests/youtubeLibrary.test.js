import { describe, expect, it } from 'vitest';
import {
  buildYoutubeHashtags,
  buildYoutubeMetadataBundle,
  buildYoutubeTags,
  buildYoutubeTitle,
  resolveYoutubeContext,
} from '../libraries/youtubeLibrary.js';

describe('youtubeLibrary', () => {
  it('validates duration and preset IDs strictly', () => {
    expect(() => resolveYoutubeContext({ totalSeconds: 0 })).toThrow(/positive integer/);
    expect(() => resolveYoutubeContext({ totalSeconds: 600, audioProfileId: 'invalid' })).toThrow(
      /Unknown audioProfileId/,
    );
    expect(() => resolveYoutubeContext({ totalSeconds: 600, breathPatternId: 'invalid' })).toThrow(
      /Unknown breathPatternId/,
    );
    expect(() => resolveYoutubeContext({ totalSeconds: 600, useCaseId: 'invalid' })).toThrow(
      /Unknown useCaseId/,
    );
  });

  it('builds YouTube titles strictly within 100 characters for both audio and silent modes', () => {
    const brownTitle = buildYoutubeTitle({
      totalSeconds: 1500,
      audioProfileId: 'brown',
      useCaseId: 'focus',
    });
    expect(brownTitle).toContain('25 Minutes Countdown Timer with Brown Noise');
    expect(brownTitle.length).toBeLessThanOrEqual(100);

    const silentTitle = buildYoutubeTitle({
      totalSeconds: 3600,
      audioProfileId: 'silent',
      useCaseId: 'sleep',
    });
    expect(silentTitle).toContain('1 Hour Silent Countdown Timer');
    expect(silentTitle.length).toBeLessThanOrEqual(100);

    const longCustom = buildYoutubeTitle({
      totalSeconds: 600,
      customTitle: 'A'.repeat(140),
    });
    expect(longCustom.length).toBe(100);
    expect(longCustom.endsWith('…')).toBe(true);
  });

  it('generates deduplicated hashtags (max 5) and use-case-aligned tags within 500 chars', () => {
    const hashtags = buildYoutubeHashtags({
      totalSeconds: 1500,
      audioProfileId: 'brown',
      useCaseId: 'focus',
    });
    expect(hashtags.length).toBeGreaterThanOrEqual(3);
    expect(hashtags.length).toBeLessThanOrEqual(5);
    expect(hashtags[0]).toBe('#BreatheAndCount');
    expect(hashtags.every((h) => /^#[A-Za-z0-9]+$/.test(h))).toBe(true);

    const sleepTags = buildYoutubeTags({
      totalSeconds: 5400,
      audioProfileId: 'black',
      breathPatternId: 'relax',
      useCaseId: 'sleep',
    });
    const tagsCsv = sleepTags.join(', ');
    expect(sleepTags.length).toBeGreaterThan(5);
    expect(tagsCsv.length).toBeLessThanOrEqual(500);
    expect(new Set(sleepTags).size).toBe(sleepTags.length);
    expect(sleepTags).toContain('black noise for sleep');
    expect(sleepTags).not.toContain('black noise for studying');

    const silentBreathTags = buildYoutubeTags({
      totalSeconds: 300,
      audioProfileId: 'silent',
      breathPatternId: 'box',
      useCaseId: 'breathwork',
    });
    expect(silentBreathTags).toContain('silent timer for relaxation');
  });

  it('assembles a full SEO metadata bundle with natural silent copy and 3+ chapter gating', () => {
    const fullBundle = buildYoutubeMetadataBundle({
      totalSeconds: 3600,
      audioProfileId: 'brown',
      breathPatternId: 'coherent',
      useCaseId: 'pomodoro',
      includeEndChime: true,
    });

    expect(fullBundle.category).toBe('Education');
    expect(fullBundle.chapters.length).toBeGreaterThanOrEqual(3);
    expect(fullBundle.description).toContain('Chapters:\n0:00 Start — 1 Hour Countdown');
    expect(fullBundle.description).toContain('https://www.youtube.com/@BreatheAndCount');
    expect(fullBundle.description).toContain('https://github.com/jaganganesh/timekeeper');
    expect(fullBundle.description.length).toBeLessThanOrEqual(5000);
    expect(fullBundle.pinnedComment).toContain('Pomodoro');

    const shortBundle = buildYoutubeMetadataBundle({
      totalSeconds: 120,
      audioProfileId: 'silent',
      breathPatternId: 'box',
      useCaseId: 'breathwork',
      includeEndChime: false,
    });

    expect(shortBundle.chapters.length).toBe(1);
    expect(shortBundle.description).not.toContain('Chapters:');
    expect(shortBundle.description).toContain('2 Minutes silent visual countdown timer.');
    expect(shortBundle.description).not.toContain('paired with silent');
    expect(shortBundle.description).toContain('Silent finish (no alarm at 00:00)');
  });
});
