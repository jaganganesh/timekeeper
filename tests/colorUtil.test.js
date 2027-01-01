import { describe, expect, it } from 'vitest';
import {
  getContrastingTextColor,
  getContrastRatio,
  getRelativeLuminance,
  hexToRgb,
  interpolateHex,
  interpolateRgb,
  isValidHexColor,
  normalizeHexColor,
  rgbToHex,
  toFfmpegHex,
} from '../utils/colorUtil.js';

describe('colorUtil', () => {
  it('validates 3-digit and 6-digit hex colors with or without leading #', () => {
    expect(isValidHexColor('#0B111E')).toBe(true);
    expect(isValidHexColor('1e3a5f')).toBe(true);
    expect(isValidHexColor('#abc')).toBe(true);
    expect(isValidHexColor(' #FFF ')).toBe(true);

    expect(isValidHexColor('##FFF')).toBe(false);
    expect(isValidHexColor('#12345')).toBe(false);
    expect(isValidHexColor('#GGGGGG')).toBe(false);
    expect(isValidHexColor('')).toBe(false);
    expect(isValidHexColor(null)).toBe(false);
  });

  it('normalizes shorthand and lowercase hex strings to uppercase #RRGGBB', () => {
    expect(normalizeHexColor('abc')).toBe('#AABBCC');
    expect(normalizeHexColor(' #0b111e ')).toBe('#0B111E');
    expect(() => normalizeHexColor('not-a-color')).toThrow(/Invalid hex color/);
    expect(() => normalizeHexColor(123)).toThrow(/must be a string/);
  });

  it('converts between hex and RGB cleanly and rejects invalid RGB objects', () => {
    expect(hexToRgb('#0B111E')).toEqual({ r: 11, g: 17, b: 30 });
    expect(rgbToHex({ r: 11, g: 17, b: 30 })).toBe('#0B111E');
    expect(rgbToHex({ r: -10, g: 300, b: 127.6 })).toBe('#00FF80');
    expect(() => rgbToHex(null)).toThrow(/must be an object/);
    expect(() => rgbToHex({ r: Number.NaN, g: 0, b: 0 })).toThrow(/finite numbers/);
  });

  it('interpolates colors smoothly and clamps t to [0, 1]', () => {
    expect(interpolateRgb('#000000', '#FFFFFF', 0)).toEqual({ r: 0, g: 0, b: 0 });
    expect(interpolateRgb('#000000', '#FFFFFF', 0.5)).toEqual({ r: 128, g: 128, b: 128 });
    expect(interpolateRgb('#000000', '#FFFFFF', 1)).toEqual({ r: 255, g: 255, b: 255 });
    expect(interpolateHex('#000000', '#FFFFFF', -2)).toBe('#000000');
    expect(interpolateHex('#000000', '#FFFFFF', 5)).toBe('#FFFFFF');
    expect(() => interpolateRgb('#000000', '#FFFFFF', Number.NaN)).toThrow(/finite number/);
  });

  it('formats FFmpeg hex colors with optional alpha and handles rounding boundaries', () => {
    expect(toFfmpegHex('#0b111e')).toBe('0x0B111E');
    expect(toFfmpegHex('#F8FAFC', 0)).toBe('0xF8FAFC@0');
    expect(toFfmpegHex('#F8FAFC', 0.75)).toBe('0xF8FAFC@0.75');
    expect(toFfmpegHex('#F8FAFC', 0.9999)).toBe('0xF8FAFC');
    expect(toFfmpegHex('#F8FAFC', 1.5)).toBe('0xF8FAFC');
    expect(() => toFfmpegHex('#F8FAFC', Number.NaN)).toThrow(/Alpha must be/);
  });

  it('computes WCAG relative luminance, contrast ratio, and optimal contrasting text colors', () => {
    expect(getRelativeLuminance('#000000')).toBeCloseTo(0, 5);
    expect(getRelativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
    expect(getContrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);

    expect(getContrastingTextColor('#0B111E', '#1E3A5F')).toBe('#F8FAFC');
    expect(getContrastingTextColor('#888888')).toBe('#0F172A');
    expect(getContrastingTextColor('#E2E8F0', '#FFFFFF')).toBe('#0F172A');
  });
});
