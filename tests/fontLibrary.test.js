import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildGoogleFontsCssUrl,
  ensureGoogleFont,
  extractTtfUrlFromCss,
  getFontCachePath,
  isValidTtfBuffer,
} from '../libraries/fontLibrary.js';

const tempDirs = [];

const createTempDir = async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'timekeeper-fontlib-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('fontLibrary', () => {
  it('validates TrueType and OpenType magic headers and rejects HTML or WOFF2 payloads', () => {
    expect(isValidTtfBuffer(Buffer.from([0x00, 0x01, 0x00, 0x00, 0x10]))).toBe(true);
    expect(isValidTtfBuffer(Buffer.from('OTTO\x00\x01'))).toBe(true);
    expect(isValidTtfBuffer(Buffer.from('wOF2\x00\x01'))).toBe(false);
    expect(isValidTtfBuffer(Buffer.from('<html>'))).toBe(false);
    expect(isValidTtfBuffer(Buffer.alloc(0))).toBe(false);
  });

  it('builds valid Google Fonts CSS2 URLs and validates inputs', () => {
    expect(buildGoogleFontsCssUrl('Plus Jakarta Sans', 600)).toBe(
      'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600&display=swap',
    );
    expect(() => buildGoogleFontsCssUrl('', 400)).toThrow(/non-empty string/);
    expect(() => buildGoogleFontsCssUrl('Inter', 50)).toThrow(/between 100 and 900/);
    expect(() => buildGoogleFontsCssUrl('Inter', 450.5)).toThrow(/between 100 and 900/);
  });

  it('prefers the latin subset .ttf URL and rejects untrusted hosts', () => {
    const multiSubsetCss = `
      /* cyrillic */
      @font-face {
        font-family: 'Inter';
        src: url(https://fonts.gstatic.com/s/inter/v18/cyrillic.ttf) format('truetype');
      }
      /* latin */
      @font-face {
        font-family: 'Inter';
        src: url(https://fonts.gstatic.com/s/inter/v18/latin.ttf) format('truetype');
      }
    `;

    expect(extractTtfUrlFromCss(multiSubsetCss)).toBe(
      'https://fonts.gstatic.com/s/inter/v18/latin.ttf',
    );

    const untrustedCss = `
      @font-face {
        src: url(https://evil.example.com/font.ttf) format('truetype');
      }
    `;
    expect(() => extractTtfUrlFromCss(untrustedCss)).toThrow(/Untrusted font host/);
    expect(() => extractTtfUrlFromCss('/* no url */')).toThrow(/Could not find a \.ttf/);
  });

  it('downloads and caches a Google Font, then reuses the cache without network calls', async () => {
    const fontsDir = await createTempDir();
    const fakeFontBytes = new Uint8Array([0, 1, 0, 0, 116, 116, 102]);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          `@font-face { src: url(https://fonts.gstatic.com/s/inter/v18/inter-600.ttf) format('truetype'); }`,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => fakeFontBytes.buffer,
      });

    const first = await ensureGoogleFont({
      fontFamily: 'Inter',
      weight: 600,
      fontsDir,
      fetchImpl: fetchMock,
    });

    expect(first.cached).toBe(false);
    expect(first.fontPath).toBe(getFontCachePath('Inter', 600, fontsDir));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const second = await ensureGoogleFont({
      fontFamily: 'Inter',
      weight: 600,
      fontsDir,
      fetchImpl: fetchMock,
    });

    expect(second.cached).toBe(true);
    expect(second.fontPath).toBe(first.fontPath);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects corrupted binary downloads, invalid timeouts, and re-downloads broken cache files', async () => {
    const fontsDir = await createTempDir();
    const targetPath = getFontCachePath('Lora', 500, fontsDir);
    await fs.writeFile(targetPath, Buffer.from('not-a-font'));

    const corruptFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          `@font-face { src: url(https://fonts.gstatic.com/s/lora/v1/lora.ttf) format('truetype'); }`,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => new TextEncoder().encode('<html>error</html>').buffer,
      });

    await expect(
      ensureGoogleFont({
        fontFamily: 'Lora',
        weight: 500,
        fontsDir,
        fetchImpl: corruptFetch,
      }),
    ).rejects.toThrow(/not a valid TrueType\/OpenType font/);

    await expect(
      ensureGoogleFont({
        fontFamily: 'Lora',
        weight: 500,
        fontsDir,
        timeoutMs: 0,
      }),
    ).rejects.toThrow(/positive finite number/);
  });
});
