const HEX_3_RE = /^[0-9a-fA-F]{3}$/;
const HEX_6_RE = /^[0-9a-fA-F]{6}$/;

const LIGHT_TEXT_HEX = '#F8FAFC';
const DARK_TEXT_HEX = '#0F172A';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const isValidHexColor = (input) => {
  if (typeof input !== 'string') {
    return false;
  }
  const stripped = input.trim().replace(/^#/, '');
  return HEX_3_RE.test(stripped) || HEX_6_RE.test(stripped);
};

export const normalizeHexColor = (input) => {
  if (typeof input !== 'string') {
    throw new Error('Hex color must be a string.');
  }

  const stripped = input.trim().replace(/^#/, '');
  if (HEX_3_RE.test(stripped)) {
    const expanded = stripped
      .split('')
      .map((ch) => `${ch}${ch}`)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }

  if (HEX_6_RE.test(stripped)) {
    return `#${stripped.toUpperCase()}`;
  }

  throw new Error(`Invalid hex color: "${input}". Expected #RGB or #RRGGBB.`);
};

export const hexToRgb = (hex) => {
  const normalized = normalizeHexColor(hex).slice(1);
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
};

export const rgbToHex = (rgb) => {
  if (!rgb || typeof rgb !== 'object') {
    throw new Error('RGB color must be an object with numeric r, g, b properties.');
  }

  const { r, g, b } = rgb;
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    throw new Error('RGB channels must be finite numbers.');
  }

  const toChannelHex = (channel) =>
    Math.round(clamp(channel, 0, 255))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();

  return `#${toChannelHex(r)}${toChannelHex(g)}${toChannelHex(b)}`;
};

export const interpolateRgb = (colorStartHex, colorEndHex, t) => {
  if (!Number.isFinite(t)) {
    throw new Error('Interpolation factor t must be a finite number.');
  }

  const ratio = clamp(t, 0, 1);
  const start = hexToRgb(colorStartHex);
  const end = hexToRgb(colorEndHex);

  return {
    r: Math.round(start.r + (end.r - start.r) * ratio),
    g: Math.round(start.g + (end.g - start.g) * ratio),
    b: Math.round(start.b + (end.b - start.b) * ratio),
  };
};

export const interpolateHex = (colorStartHex, colorEndHex, t) =>
  rgbToHex(interpolateRgb(colorStartHex, colorEndHex, t));

export const toFfmpegHex = (hex, alpha = 1) => {
  if (!Number.isFinite(alpha)) {
    throw new Error('Alpha must be a finite number between 0 and 1.');
  }

  const clean = normalizeHexColor(hex).slice(1);
  const roundedAlpha = Number(clamp(alpha, 0, 1).toFixed(3));
  if (roundedAlpha === 1) {
    return `0x${clean}`;
  }
  return `0x${clean}@${roundedAlpha}`;
};

export const getRelativeLuminance = (hex) => {
  const { r, g, b } = hexToRgb(hex);
  const linearize = (channel) => {
    const sRgb = channel / 255;
    return sRgb <= 0.03928 ? sRgb / 12.92 : ((sRgb + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
};

const computeContrastFromLuminance = (lumA, lumB) => {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
};

const LIGHT_TEXT_LUMINANCE = getRelativeLuminance(LIGHT_TEXT_HEX);
const DARK_TEXT_LUMINANCE = getRelativeLuminance(DARK_TEXT_HEX);

export const getContrastRatio = (hexA, hexB) =>
  computeContrastFromLuminance(getRelativeLuminance(hexA), getRelativeLuminance(hexB));

export const getContrastingTextColor = (colorStartHex, colorEndHex = colorStartHex) => {
  const startNorm = normalizeHexColor(colorStartHex);
  const endNorm = normalizeHexColor(colorEndHex);
  const avgLuminance =
    startNorm === endNorm
      ? getRelativeLuminance(startNorm)
      : (getRelativeLuminance(startNorm) + getRelativeLuminance(endNorm)) / 2;

  const lightContrast = computeContrastFromLuminance(avgLuminance, LIGHT_TEXT_LUMINANCE);
  const darkContrast = computeContrastFromLuminance(avgLuminance, DARK_TEXT_LUMINANCE);

  return darkContrast > lightContrast ? DARK_TEXT_HEX : LIGHT_TEXT_HEX;
};
