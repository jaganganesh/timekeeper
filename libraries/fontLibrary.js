import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_CONFIG } from '../configuration.js';
import { ensureDirectory, sanitizeSlug } from '../utils/fileUtil.js';

const GOOGLE_FONTS_CSS_BASE = 'https://fonts.googleapis.com/css2';
const ALLOWED_FONT_HOST = 'fonts.gstatic.com';
const TTF_USER_AGENT = 'timekeeper-font-fetcher/1.0';
const DEFAULT_TIMEOUT_MS = 15000;

const LATIN_BLOCK_RE = /\/\*\s*latin\s*\*\/\s*@font-face\s*\{([^}]*)\}/i;
const TTF_URL_RE = /url\((['"]?)(https:\/\/[^)'"]+\.ttf)\1\)/i;

const assertFontFamily = (fontFamily) => {
  if (typeof fontFamily !== 'string' || !fontFamily.trim()) {
    throw new Error('fontFamily must be a non-empty string.');
  }
  return fontFamily.trim();
};

const assertFontWeight = (weight) => {
  if (!Number.isInteger(weight) || weight < 100 || weight > 900) {
    throw new Error('fontWeight must be an integer between 100 and 900.');
  }
  return weight;
};

export const isValidTtfBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.byteLength < 4) {
    return false;
  }

  const isTrueType =
    buffer[0] === 0x00 && buffer[1] === 0x01 && buffer[2] === 0x00 && buffer[3] === 0x00;
  if (isTrueType) {
    return true;
  }

  const tag = buffer.subarray(0, 4).toString('ascii');
  return tag === 'OTTO' || tag === 'true' || tag === 'ttcf';
};

export const buildGoogleFontsCssUrl = (fontFamily, weight = DEFAULT_CONFIG.timer.fontWeight) => {
  const family = assertFontFamily(fontFamily);
  const validWeight = assertFontWeight(weight);
  const encodedFamily = encodeURIComponent(family).replace(/%20/g, '+');
  return `${GOOGLE_FONTS_CSS_BASE}?family=${encodedFamily}:wght@${validWeight}&display=swap`;
};

export const extractTtfUrlFromCss = (cssText) => {
  if (typeof cssText !== 'string' || !cssText.trim()) {
    throw new Error('Google Fonts CSS response is empty.');
  }

  const latinMatch = cssText.match(LATIN_BLOCK_RE);
  const targetBlock = latinMatch ? latinMatch[1] : cssText;
  const urlMatch = targetBlock.match(TTF_URL_RE) || cssText.match(TTF_URL_RE);

  if (!urlMatch) {
    throw new Error('Could not find a .ttf font URL in the Google Fonts CSS response.');
  }

  const parsedUrl = new URL(urlMatch[2]);
  if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== ALLOWED_FONT_HOST) {
    throw new Error(`Untrusted font host: "${parsedUrl.hostname}".`);
  }

  return parsedUrl.toString();
};

export const getFontCachePath = (
  fontFamily,
  weight = DEFAULT_CONFIG.timer.fontWeight,
  fontsDir = DEFAULT_CONFIG.paths.fontsDir,
) => {
  const family = assertFontFamily(fontFamily);
  const validWeight = assertFontWeight(weight);
  if (typeof fontsDir !== 'string' || !fontsDir.trim()) {
    throw new Error('fontsDir must be a non-empty string.');
  }

  const slug = sanitizeSlug(family, 'font');
  return path.join(path.resolve(fontsDir), `${slug}-${validWeight}.ttf`);
};

const hasValidCachedFont = async (filePath) => {
  try {
    const handle = await fs.open(filePath, 'r');
    try {
      const header = Buffer.alloc(4);
      const { bytesRead } = await handle.read(header, 0, 4, 0);
      return bytesRead === 4 && isValidTtfBuffer(header);
    } finally {
      await handle.close();
    }
  } catch {
    return false;
  }
};

const writeBinaryFileAtomic = async (filePath, buffer) => {
  const resolved = path.resolve(filePath);
  await ensureDirectory(path.dirname(resolved));

  const tempPath = `${resolved}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(tempPath, buffer);
    await fs.rename(tempPath, resolved);
    return resolved;
  } catch (error) {
    await fs.unlink(tempPath).catch(() => {});
    throw error;
  }
};

export const ensureGoogleFont = async ({
  fontFamily = DEFAULT_CONFIG.timer.fontFamily,
  weight = DEFAULT_CONFIG.timer.fontWeight,
  fontsDir = DEFAULT_CONFIG.paths.fontsDir,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) => {
  const family = assertFontFamily(fontFamily);
  const validWeight = assertFontWeight(weight);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error('timeoutMs must be a positive finite number.');
  }

  const fontPath = getFontCachePath(family, validWeight, fontsDir);

  if (await hasValidCachedFont(fontPath)) {
    return { fontFamily: family, weight: validWeight, fontPath, cached: true };
  }

  if (typeof fetchImpl !== 'function') {
    throw new Error('A valid fetch implementation is required to download Google Fonts.');
  }

  const cssUrl = buildGoogleFontsCssUrl(family, validWeight);
  const cssResponse = await fetchImpl(cssUrl, {
    headers: { 'User-Agent': TTF_USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!cssResponse.ok) {
    throw new Error(
      `Failed to fetch Google Font "${family}" (HTTP ${cssResponse.status}). Check the font name and weight.`,
    );
  }

  const cssText = await cssResponse.text();
  const ttfUrl = extractTtfUrlFromCss(cssText);

  const fontResponse = await fetchImpl(ttfUrl, {
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!fontResponse.ok) {
    throw new Error(
      `Failed to download .ttf binary for "${family}" (HTTP ${fontResponse.status}).`,
    );
  }

  const arrayBuffer = await fontResponse.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (!isValidTtfBuffer(buffer)) {
    throw new Error(`Downloaded binary for "${family}" is not a valid TrueType/OpenType font.`);
  }

  await writeBinaryFileAtomic(fontPath, buffer);
  return { fontFamily: family, weight: validWeight, fontPath, cached: false };
};
