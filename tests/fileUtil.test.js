import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildOutputFilePaths,
  ensureDirectory,
  escapeFfmpegFilterPath,
  fileExists,
  sanitizeSlug,
  writeTextFileAtomic,
} from '../utils/fileUtil.js';

const tempDirs = [];

const createTempDir = async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'timekeeper-fileutil-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('fileUtil', () => {
  it('sanitizes slugs, trims trailing hyphens after truncation, and guards Windows reserved names', () => {
    expect(sanitizeSlug('1 Hour Brown Noise! (4-4)')).toBe('1-hour-brown-noise-4-4');
    expect(sanitizeSlug('   ---   ')).toBe('timer');
    expect(sanitizeSlug('CON')).toBe('timer');
    expect(sanitizeSlug('nul', 'safe-name')).toBe('safe-name');
    expect(sanitizeSlug('LPT1')).toBe('timer');
    expect(sanitizeSlug(null, 'fallback')).toBe('fallback');

    const longWithBoundaryDash = `${'a'.repeat(79)}-extra`;
    expect(sanitizeSlug(longWithBoundaryDash)).toBe('a'.repeat(79));
  });

  it('builds paired .mp4 and .metadata.txt paths from timer options or custom slug', () => {
    const result = buildOutputFilePaths({
      outputDir: 'resources/output',
      durationCompact: '25m',
      audioProfileId: 'brown',
      breathPatternId: 'coherent',
      useCaseId: 'focus',
    });

    expect(result.slug).toBe('25m-brown-coherent-focus');
    expect(result.videoPath.endsWith(`${path.sep}25m-brown-coherent-focus.mp4`)).toBe(true);
    expect(result.metadataPath.endsWith(`${path.sep}25m-brown-coherent-focus.metadata.txt`)).toBe(
      true,
    );

    const custom = buildOutputFilePaths({
      outputDir: 'resources/output',
      customSlug: 'My Calm Night Timer!',
    });
    expect(custom.slug).toBe('my-calm-night-timer');

    expect(() => buildOutputFilePaths({ outputDir: '' })).toThrow(/non-empty string/);
  });

  it('creates directories, checks existence, overwrites atomically, and leaves no temp files', async () => {
    const root = await createTempDir();
    const nestedDir = path.join(root, 'a', 'b');
    const targetFile = path.join(nestedDir, 'test.metadata.txt');

    expect(await fileExists(targetFile)).toBe(false);
    await ensureDirectory(nestedDir);
    await writeTextFileAtomic(targetFile, 'Initial Draft\n');
    await writeTextFileAtomic(targetFile, 'BreatheAndCount Metadata\n');

    expect(await fileExists(targetFile)).toBe(true);
    expect(await fs.readFile(targetFile, 'utf8')).toBe('BreatheAndCount Metadata\n');

    const entries = await fs.readdir(nestedDir);
    expect(entries).toEqual(['test.metadata.txt']);

    await expect(writeTextFileAtomic('', 'data')).rejects.toThrow(/non-empty string/);
    await expect(writeTextFileAtomic(targetFile, 123)).rejects.toThrow(/must be a string/);
  });

  it('escapes Windows drive colons, backslashes, and single quotes for FFmpeg filter paths', () => {
    const escaped = escapeFfmpegFilterPath("resources/fonts/Jagan's Font.ttf");
    expect(escaped).not.toContain('\\/');
    expect(escaped).toContain("Jagan\\'s Font.ttf");
    if (process.platform === 'win32') {
      expect(escaped).toMatch(/^[A-Za-z]\\:\//);
    }
    expect(() => escapeFfmpegFilterPath('   ')).toThrow(/non-empty string/);
  });
});
