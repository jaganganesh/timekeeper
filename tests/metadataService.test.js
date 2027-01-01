import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildYoutubeMetadataBundle } from '../libraries/youtubeLibrary.js';
import { formatMetadataDocument, generateMetadataFile } from '../services/metadataService.js';

const tempDirs = [];

const createTempDir = async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'timekeeper-meta-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('metadataService', () => {
  it('formats a complete YouTube upload metadata sheet and rejects malformed bundles', () => {
    const bundle = buildYoutubeMetadataBundle({
      totalSeconds: 1500,
      audioProfileId: 'brown',
      breathPatternId: 'coherent',
      useCaseId: 'focus',
    });

    const doc = formatMetadataDocument({
      bundle,
      videoFileName: '25m-brown-coherent-focus.mp4',
      renderSummary: {
        durationLabel: '25 Minutes',
        resolution: '1920x1080 @ 30fps',
      },
    });

    expect(doc).toContain('BREATHEANDCOUNT — YOUTUBE UPLOAD METADATA');
    expect(doc).toContain(`[TITLE] (${bundle.title.length}/100 chars)`);
    expect(doc).toContain(bundle.title);
    expect(doc).toContain('[CATEGORY]\nEducation');
    expect(doc).toContain('[TAGS]');
    expect(doc).toContain('[PINNED COMMENT]');
    expect(doc).toContain('Video File: 25m-brown-coherent-focus.mp4');
    expect(doc).toContain('Resolution: 1920x1080 @ 30fps');
    expect(doc.endsWith('\n')).toBe(true);

    expect(() => formatMetadataDocument({ bundle: null })).toThrow(/valid metadata object/);
    expect(() =>
      formatMetadataDocument({ bundle: { title: '', description: 'x', tags: [], hashtags: [] } }),
    ).toThrow(/bundle\.title/);
  });

  it('writes the .metadata.txt file atomically with full SEO sections and render details', async () => {
    const dir = await createTempDir();
    const metadataPath = path.join(dir, '1h-black-relax-sleep.metadata.txt');
    const videoPath = path.join(dir, '1h-black-relax-sleep.mp4');

    const result = await generateMetadataFile({
      metadataPath,
      videoPath,
      totalSeconds: 3600,
      audioProfileId: 'black',
      breathPatternId: 'relax',
      useCaseId: 'sleep',
      includeEndChime: false,
      colorStart: '#0b111e',
      colorEnd: '#1e3a5f',
    });

    expect(result.metadataPath).toBe(path.resolve(metadataPath));
    const diskContent = await fs.readFile(metadataPath, 'utf8');
    expect(diskContent).toBe(result.content);
    expect(diskContent).toContain('Video File: 1h-black-relax-sleep.mp4');
    expect(diskContent).toContain('Gradient: #0B111E -> #1E3A5F');
    expect(diskContent).toContain('End Chime: Disabled (silent finish)');
    expect(diskContent).toContain('Chapters:\n0:00 Start — 1 Hour Countdown');

    const entries = await fs.readdir(dir);
    expect(entries).toEqual(['1h-black-relax-sleep.metadata.txt']);
  });

  it('rejects invalid metadataPath, invalid hex colors, or unknown presets before writing', async () => {
    const dir = await createTempDir();
    const metadataPath = path.join(dir, 'bad.metadata.txt');

    await expect(generateMetadataFile({ metadataPath: '', totalSeconds: 60 })).rejects.toThrow(
      /non-empty string/,
    );
    await expect(
      generateMetadataFile({ metadataPath, totalSeconds: 60, audioProfileId: 'invalid' }),
    ).rejects.toThrow(/Unknown audioProfileId/);
    await expect(
      generateMetadataFile({ metadataPath, totalSeconds: 60, colorStart: 'not-hex' }),
    ).rejects.toThrow(/Invalid hex color/);
  });
});
