import { describe, expect, it } from 'vitest';
import {
  buildChapters,
  formatChapterTimestamp,
  formatClock,
  formatCompactDuration,
  formatHumanDuration,
  getBreathCycleSeconds,
  parseDurationToSeconds,
} from '../utils/timeUtil.js';

describe('timeUtil', () => {
  it('parses hours, minutes, and seconds into total seconds and rejects invalid bounds', () => {
    expect(parseDurationToSeconds(0, 25)).toBe(1500);
    expect(parseDurationToSeconds(1, 30, 15)).toBe(5415);
    expect(parseDurationToSeconds(24, 0, 0)).toBe(86400);

    expect(() => parseDurationToSeconds(0, 0, 0)).toThrow(/greater than 0/);
    expect(() => parseDurationToSeconds(24, 0, 1)).toThrow(/cannot exceed 24 hours/);
    expect(() => parseDurationToSeconds(-1, 10)).toThrow(/non-negative integer/);
    expect(() => parseDurationToSeconds(0, 1.5)).toThrow(/non-negative integer/);
  });

  it('formats clock strings cleanly with optional forced hours', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(0, true)).toBe('00:00:00');
    expect(formatClock(1500)).toBe('25:00');
    expect(formatClock(1500, true)).toBe('00:25:00');
    expect(formatClock(3661.9)).toBe('01:01:01');
    expect(() => formatClock(-5)).toThrow(/non-negative finite/);
  });

  it('formats YouTube chapter timestamps without leading zero on the highest unit', () => {
    expect(formatChapterTimestamp(0)).toBe('0:00');
    expect(formatChapterTimestamp(305)).toBe('5:05');
    expect(formatChapterTimestamp(3600)).toBe('1:00:00');
    expect(formatChapterTimestamp(5405)).toBe('1:30:05');
  });

  it('formats human-readable and compact durations accurately', () => {
    expect(formatHumanDuration(0)).toBe('0 Seconds');
    expect(formatHumanDuration(60)).toBe('1 Minute');
    expect(formatHumanDuration(1500)).toBe('25 Minutes');
    expect(formatHumanDuration(3600)).toBe('1 Hour');
    expect(formatHumanDuration(5400)).toBe('1 Hour 30 Minutes');
    expect(formatHumanDuration(90)).toBe('1 Minute 30 Seconds');

    expect(formatCompactDuration(0)).toBe('0s');
    expect(formatCompactDuration(1500)).toBe('25m');
    expect(formatCompactDuration(5400)).toBe('1h-30m');
    expect(formatCompactDuration(45)).toBe('45s');
  });

  it('builds strictly ascending YouTube chapters with no timestamp collisions', () => {
    const tenMin = buildChapters(600);
    expect(tenMin).toEqual([
      { seconds: 0, timestamp: '0:00', label: 'Start — 10 Minutes Countdown' },
      { seconds: 300, timestamp: '5:00', label: 'Halfway Mark' },
      { seconds: 595, timestamp: '9:55', label: 'Gentle Completion Chime' },
    ]);

    const oneHour = buildChapters(3600);
    expect(oneHour.map((c) => c.timestamp)).toEqual(['0:00', '15:00', '30:00', '55:00', '59:55']);

    const silentShort = buildChapters(120, { includeEndChime: false });
    expect(silentShort).toEqual([
      { seconds: 0, timestamp: '0:00', label: 'Start — 2 Minutes Countdown' },
    ]);

    expect(() => buildChapters(0)).toThrow(/greater than 0/);
  });

  it('computes breath cycle duration and validates phase timings', () => {
    expect(getBreathCycleSeconds({ inhaleSeconds: 4, exhaleSeconds: 4 })).toBe(8);
    expect(
      getBreathCycleSeconds({
        inhaleSeconds: 5.5,
        holdInSeconds: 0,
        exhaleSeconds: 5.5,
        holdOutSeconds: 0,
      }),
    ).toBe(11);
    expect(
      getBreathCycleSeconds({
        inhaleSeconds: 4,
        holdInSeconds: 7,
        exhaleSeconds: 8,
        holdOutSeconds: 0,
      }),
    ).toBe(19);

    expect(() => getBreathCycleSeconds({ inhaleSeconds: 0, exhaleSeconds: 4 })).toThrow(
      /greater than 0/,
    );
    expect(() => getBreathCycleSeconds(null)).toThrow(/must be an object/);
  });
});
