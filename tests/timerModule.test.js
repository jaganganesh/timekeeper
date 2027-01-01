import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createTimerPackage, normalizeTimerRequest } from '../modules/timerModule.js';

describe('timerModule', () => {
  it('normalizes duration, gradientStyle, and builds paired paths', () => {
    const fromParts = normalizeTimerRequest({
      hours: 1,
      minutes: 30,
      audioProfileId: 'black',
      breathPatternId: 'relax',
      gradientStyle: 'radial',
      useCaseId: 'sleep',
      outputDir: 'resources/output',
    });

    expect(fromParts.totalSeconds).toBe(5400);
    expect(fromParts.durationCompact).toBe('1h-30m');
    expect(fromParts.durationHuman).toBe('1 Hour 30 Minutes');
    expect(fromParts.gradientStyle).toBe('radial');
    expect(fromParts.slug).toBe('1h-30m-black-relax-sleep');
    expect(fromParts.videoPath.endsWith(`${path.sep}1h-30m-black-relax-sleep.mp4`)).toBe(true);
    expect(
      fromParts.metadataPath.endsWith(`${path.sep}1h-30m-black-relax-sleep.metadata.txt`),
    ).toBe(true);

    const fromSeconds = normalizeTimerRequest({ totalSeconds: 1500, customSlug: 'Deep Sprint' });
    expect(fromSeconds.totalSeconds).toBe(1500);
    expect(fromSeconds.gradientStyle).toBe('vertical');
    expect(fromSeconds.slug).toBe('deep-sprint');
  });

  it('rejects missing duration, invalid presets, invalid gradientStyle, or skipping both outputs', () => {
    expect(() => normalizeTimerRequest(null)).toThrow(/must be an object/);
    expect(() => normalizeTimerRequest({})).toThrow(/Duration is required/);
    expect(() => normalizeTimerRequest({ totalSeconds: 0 })).toThrow(/positive integer/);
    expect(() => normalizeTimerRequest({ totalSeconds: 90000 })).toThrow(/cannot exceed/);
    expect(() => normalizeTimerRequest({ totalSeconds: 60, audioProfileId: 'invalid' })).toThrow(
      /Unknown audioProfileId/,
    );
    expect(() => normalizeTimerRequest({ totalSeconds: 60, breathPatternId: 'invalid' })).toThrow(
      /Unknown breathPatternId/,
    );
    expect(() => normalizeTimerRequest({ totalSeconds: 60, gradientStyle: 'invalid' })).toThrow(
      /Unknown gradientStyle/,
    );
    expect(() => normalizeTimerRequest({ totalSeconds: 60, useCaseId: 'invalid' })).toThrow(
      /Unknown useCaseId/,
    );
    expect(() => normalizeTimerRequest({ totalSeconds: 60, fontWeight: 50 })).toThrow(/fontWeight/);
    expect(() =>
      normalizeTimerRequest({ totalSeconds: 60, skipVideo: true, skipMetadata: true }),
    ).toThrow(/Cannot skip both/);
  });

  it('supports dryRun without invoking FFmpeg or writing files', async () => {
    const checkMock = vi.fn();
    const renderMock = vi.fn();
    const metaMock = vi.fn();

    const result = await createTimerPackage(
      { minutes: 25, gradientStyle: 'diagonal', dryRun: true },
      {
        checkFfmpegAvailableImpl: checkMock,
        renderTimerVideoImpl: renderMock,
        generateMetadataFileImpl: metaMock,
      },
    );

    expect(result.dryRun).toBe(true);
    expect(result.totalSeconds).toBe(1500);
    expect(result.gradientStyle).toBe('diagonal');
    expect(result.videoPath).toContain('.mp4');
    expect(result.metadataPath).toContain('.metadata.txt');
    expect(checkMock).not.toHaveBeenCalled();
    expect(renderMock).not.toHaveBeenCalled();
    expect(metaMock).not.toHaveBeenCalled();
  });

  it('fails fast on aborted signal or missing custom audio/font files', async () => {
    const abortController = new AbortController();
    abortController.abort();

    await expect(
      createTimerPackage({ minutes: 5 }, { signal: abortController.signal }),
    ).rejects.toThrow(/aborted before start/);

    const missingFileMock = vi.fn().mockResolvedValue(false);
    await expect(
      createTimerPackage(
        { minutes: 5, customAudioPath: 'resources/audio/missing.mp3' },
        { fileExistsImpl: missingFileMock },
      ),
    ).rejects.toThrow(/Custom audio file not found/);

    await expect(
      createTimerPackage(
        { minutes: 5, fontPath: 'resources/fonts/missing.ttf' },
        { fileExistsImpl: missingFileMock },
      ),
    ).rejects.toThrow(/Custom font file not found/);
  });

  it('orchestrates FFmpeg check, video render with gradientStyle, and metadata generation end-to-end', async () => {
    const checkMock = vi.fn().mockResolvedValue({
      available: true,
      binary: 'ffmpeg',
      version: 'ffmpeg version 7.1',
    });
    const renderMock = vi.fn().mockResolvedValue({
      outputPath: path.resolve('resources/output/25m-brown-coherent-focus.mp4'),
      fontPath: path.resolve('resources/fonts/inter-600.ttf'),
      textColor: '#F8FAFC',
      cycleSeconds: 8,
      gradientStyle: 'radial',
    });
    const metaMock = vi.fn().mockResolvedValue({
      metadataPath: path.resolve('resources/output/25m-brown-coherent-focus.metadata.txt'),
      bundle: { title: '25 Minutes Countdown Timer' },
      content: 'metadata',
    });

    const result = await createTimerPackage(
      {
        minutes: 25,
        audioProfileId: 'brown',
        breathPatternId: 'coherent',
        gradientStyle: 'radial',
        useCaseId: 'focus',
      },
      {
        checkFfmpegAvailableImpl: checkMock,
        renderTimerVideoImpl: renderMock,
        generateMetadataFileImpl: metaMock,
      },
    );

    expect(checkMock).toHaveBeenCalledTimes(1);
    expect(renderMock).toHaveBeenCalledWith(expect.objectContaining({ gradientStyle: 'radial' }));
    expect(metaMock).toHaveBeenCalledTimes(1);
    expect(result.dryRun).toBe(false);
    expect(result.gradientStyle).toBe('radial');
    expect(result.ffmpegVersion).toBe('ffmpeg version 7.1');
    expect(result.videoPath).toContain('25m-brown-coherent-focus.mp4');
    expect(result.metadataPath).toContain('25m-brown-coherent-focus.metadata.txt');
    expect(result.metadata).toEqual({ title: '25 Minutes Countdown Timer' });
  });

  it('supports metadata-only mode (skipVideo) without checking or invoking FFmpeg', async () => {
    const checkMock = vi.fn();
    const renderMock = vi.fn();
    const metaMock = vi.fn().mockResolvedValue({
      metadataPath: path.resolve('resources/output/10m-brown-coherent-focus.metadata.txt'),
      bundle: { title: '10 Minutes Countdown Timer' },
      content: 'metadata',
    });

    const result = await createTimerPackage(
      { minutes: 10, skipVideo: true },
      {
        checkFfmpegAvailableImpl: checkMock,
        renderTimerVideoImpl: renderMock,
        generateMetadataFileImpl: metaMock,
      },
    );

    expect(checkMock).not.toHaveBeenCalled();
    expect(renderMock).not.toHaveBeenCalled();
    expect(metaMock).toHaveBeenCalledTimes(1);
    expect(result.videoPath).toBeNull();
    expect(result.metadataPath).toContain('10m-brown-coherent-focus.metadata.txt');
  });
});
