import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BREATH_PATTERNS } from '../configuration.js';
import {
  buildBreathCueFilters,
  buildBreathWaveExpression,
  buildComposePass2Args,
  buildCountdownDrawtext,
  buildGradientPass1Args,
  GRADIENT_STYLES,
  renderTimerVideo,
  validateVideoOptions,
} from '../services/videoService.js';

const tempDirs = [];

const createTempDir = async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'timekeeper-video-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('videoService', () => {
  it('validates dimensions, fps, crf, fontSize, breath pattern, gradientStyle, and auto-contrasts textColor', () => {
    const dark = validateVideoOptions({
      totalSeconds: 600,
      colorStart: '#0B111E',
      colorEnd: '#1E3A5F',
      gradientStyle: 'radial',
    });
    expect(dark.textColor).toBe('#F8FAFC');
    expect(dark.cycleSeconds).toBe(8);
    expect(dark.gradientStyle).toBe('radial');

    const light = validateVideoOptions({
      totalSeconds: 600,
      colorStart: '#E2E8F0',
      colorEnd: '#FFFFFF',
    });
    expect(light.textColor).toBe('#0F172A');
    expect(light.gradientStyle).toBe('vertical');

    expect(() => validateVideoOptions({ totalSeconds: 0 })).toThrow(/positive integer/);
    expect(() => validateVideoOptions({ totalSeconds: 60, width: 1921 })).toThrow(/even integer/);
    expect(() => validateVideoOptions({ totalSeconds: 60, fps: 0 })).toThrow(/fps/);
    expect(() => validateVideoOptions({ totalSeconds: 60, crf: 60 })).toThrow(/crf/);
    expect(() => validateVideoOptions({ totalSeconds: 60, fontSize: 10 })).toThrow(/fontSize/);
    expect(() => validateVideoOptions({ totalSeconds: 60, breathPatternId: 'bad' })).toThrow(
      /Unknown breathPatternId/,
    );
    expect(() => validateVideoOptions({ totalSeconds: 60, breathPatternId: 'toString' })).toThrow(
      /Unknown breathPatternId/,
    );
    expect(() => validateVideoOptions({ totalSeconds: 60, gradientStyle: 'swirl' })).toThrow(
      /Unknown gradientStyle/,
    );
    expect(() => validateVideoOptions({ totalSeconds: 60, gradientStyle: 'toString' })).toThrow(
      /Unknown gradientStyle/,
    );
  });

  it('builds cosine breath wave expressions and Pass 1 low-res gradient args for all gradient styles', () => {
    const boxExpr = buildBreathWaveExpression(BREATH_PATTERNS.box);
    expect(boxExpr).toContain('mod(T,16)');
    expect(boxExpr).toContain('cos(PI*');

    for (const style of Object.keys(GRADIENT_STYLES)) {
      const pass1 = buildGradientPass1Args({
        outputPath: 'temp/cycle.mp4',
        breathPatternId: 'coherent',
        gradientStyle: style,
        colorStart: '#0B111E',
        colorEnd: '#1E3A5F',
      });
      expect(pass1.cycleSeconds).toBe(8);
      expect(pass1.gradientStyle).toBe(style);
      expect(pass1.args).toContain('-an');
      expect(pass1.args).toContain('yuv420p');
      const filterArg = pass1.args[pass1.args.indexOf('-i') + 1];
      expect(filterArg).toContain('color=c=black:s=64x36:r=30:d=8');
      expect(filterArg).toContain(GRADIENT_STYLES[style]);
      expect(filterArg).toContain('scale=1920:1080:flags=bilinear');
    }
  });

  it('builds fixed-slot countdown drawtext for MM:SS and HH:MM:SS so colons never jitter', () => {
    const shortClock = buildCountdownDrawtext({
      totalSeconds: 1500,
      fontPath: 'resources/fonts/inter-600.ttf',
    });
    const shortFilters = shortClock.split(',drawtext=');
    expect(shortFilters).toHaveLength(5);
    expect(shortClock).toContain('max(0\\,1500-floor(t))');
    expect(shortClock).not.toContain('/3600');
    expect(shortClock).toContain("text='\\:'");
    expect(shortClock).toContain('x=(w-text_w)/2:y=(h-text_h)/2');

    const hourClock = buildCountdownDrawtext({
      totalSeconds: 3600,
      fontPath: 'resources/fonts/inter-600.ttf',
    });
    const hourFilters = hourClock.split(',drawtext=');
    expect(hourFilters).toHaveLength(8);
    expect(hourClock).toContain('/3600');

    const cues = buildBreathCueFilters({
      breathPattern: BREATH_PATTERNS.box,
      fontPath: 'resources/fonts/inter-600.ttf',
      totalSeconds: 300,
    });
    expect(cues).toHaveLength(4);
    expect(cues[0]).toContain("text='Inhale'");
    expect(cues[0]).toContain('lt(t\\,300)*gte(mod(t\\,16)\\,0)*lt(mod(t\\,16)\\,4)');
    expect(cues[2]).toContain("text='Exhale'");
  });

  it('builds Pass 2 compose args with 1s end hold on 00:00, looped background, audio mux, and +faststart', () => {
    const pass2 = buildComposePass2Args({
      cycleVideoPath: 'temp/cycle.mp4',
      outputPath: 'resources/output/test.mp4',
      fontPath: 'resources/fonts/inter-600.ttf',
      totalSeconds: 300,
      audioProfileId: 'brown',
      breathPatternId: 'coherent',
      gradientStyle: 'radial',
      includeEndChime: true,
      showBreathCue: true,
    });

    expect(pass2.gradientStyle).toBe('radial');
    expect(pass2.renderDurationSeconds).toBe(301);
    expect(pass2.args[pass2.args.indexOf('-t') + 1]).toBe('301');
    expect(pass2.args).toContain('-stream_loop');
    expect(pass2.args).toContain('+faststart');
    expect(pass2.args).toContain('[vout]');
    expect(pass2.args).toContain('[aout]');

    const filterComplex = pass2.args[pass2.args.indexOf('-filter_complex') + 1];
    expect(filterComplex).toContain('[0:v]trim=0:301');
    expect(filterComplex).toContain('max(0\\,300-floor(t))');
    expect(filterComplex).toContain('lt(t\\,300)*');
    expect(filterComplex).toContain("text='Inhale'");
    expect(filterComplex).toContain('anoisesrc=color=brown');
  });

  it('fails fast before font downloads or FFmpeg execution when video or audio options are invalid', async () => {
    const dir = await createTempDir();
    const fontMock = vi.fn();
    const runMock = vi.fn();

    await expect(
      renderTimerVideo({
        outputPath: path.join(dir, 'invalid-duration.mp4'),
        totalSeconds: 0,
        ensureGoogleFontImpl: fontMock,
        runFfmpegImpl: runMock,
      }),
    ).rejects.toThrow(/positive integer/);

    await expect(
      renderTimerVideo({
        outputPath: path.join(dir, 'invalid-audio.mp4'),
        totalSeconds: 60,
        audioProfileId: 'nonexistent',
        ensureGoogleFontImpl: fontMock,
        runFfmpegImpl: runMock,
      }),
    ).rejects.toThrow(/Unknown audioProfileId/);

    expect(fontMock).not.toHaveBeenCalled();
    expect(runMock).not.toHaveBeenCalled();
  });

  it('orchestrates Pass 1 and Pass 2, resolves Google Font, reports progress, and cleans up temp file', async () => {
    const dir = await createTempDir();
    const outPath = path.join(dir, 'final.mp4');
    const fontMock = vi.fn().mockResolvedValue({ fontPath: path.join(dir, 'font.ttf') });
    const progressEvents = [];
    let capturedTempPath = '';

    const runMock = vi.fn().mockImplementation(async (args, opts) => {
      if (runMock.mock.calls.length === 1) {
        capturedTempPath = args[args.length - 1];
        await fs.writeFile(capturedTempPath, Buffer.from('fake-cycle'));
      }
      opts.onProgress?.({ currentSeconds: 5, totalSeconds: 10, percent: 50, rawLine: '' });
      return { code: 0, stdout: '', stderr: '' };
    });

    const result = await renderTimerVideo({
      outputPath: outPath,
      totalSeconds: 30,
      audioProfileId: 'pink',
      breathPatternId: 'coherent',
      gradientStyle: 'radial',
      ensureGoogleFontImpl: fontMock,
      runFfmpegImpl: runMock,
      onProgress: (e) => progressEvents.push(e),
    });

    expect(fontMock).toHaveBeenCalledTimes(1);
    expect(runMock).toHaveBeenCalledTimes(2);
    expect(runMock.mock.calls[1][1].totalDurationSeconds).toBe(31);
    expect(result.outputPath).toBe(path.resolve(outPath));
    expect(result.gradientStyle).toBe('radial');
    expect(result.renderDurationSeconds).toBe(31);
    expect(progressEvents.map((e) => [e.stage, e.overallPercent])).toEqual([
      ['background', 2.5],
      ['compose', 52.5],
    ]);

    await expect(fs.access(capturedTempPath)).rejects.toThrow();
  });
});
