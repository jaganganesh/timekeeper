import { describe, expect, it } from 'vitest';
import {
  AUDIO_PROFILES,
  BREATH_PATTERNS,
  CHANNEL_CONFIG,
  DEFAULT_CONFIG,
  USE_CASE_PRESETS,
} from '../configuration.js';

describe('configuration', () => {
  it('exposes immutable channel configuration for BreatheAndCount', () => {
    expect(CHANNEL_CONFIG.name).toBe('BreatheAndCount');
    expect(CHANNEL_CONFIG.handle).toBe('@BreatheAndCount');
    expect(CHANNEL_CONFIG.repoUrl).toBe('https://github.com/jaganganesh/timekeeper');
    expect(Object.isFrozen(CHANNEL_CONFIG)).toBe(true);
  });

  it('defines valid positive breath pattern cycles', () => {
    for (const pattern of Object.values(BREATH_PATTERNS)) {
      const cycleTotal =
        pattern.inhaleSeconds +
        pattern.holdInSeconds +
        pattern.exhaleSeconds +
        pattern.holdOutSeconds;
      expect(pattern.inhaleSeconds).toBeGreaterThan(0);
      expect(pattern.exhaleSeconds).toBeGreaterThan(0);
      expect(cycleTotal).toBeGreaterThan(0);
    }
  });

  it('ensures default timer presets reference valid breath, audio, and use-case IDs', () => {
    expect(BREATH_PATTERNS[DEFAULT_CONFIG.timer.breathPattern]).toBeDefined();
    expect(AUDIO_PROFILES[DEFAULT_CONFIG.timer.audioProfile]).toBeDefined();
    expect(USE_CASE_PRESETS[DEFAULT_CONFIG.timer.useCase]).toBeDefined();
    expect(DEFAULT_CONFIG.timer.colorStart).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(DEFAULT_CONFIG.timer.colorEnd).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });
});
