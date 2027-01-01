import { describe, expect, it, vi } from 'vitest';
import {
  formatHelpText,
  formatPresetsText,
  formatProgressBar,
  isDirectExecution,
  parseCliArgs,
  parseDurationFlag,
  runCli,
} from '../index.js';

const createMemoryStream = (isTTY = false) => {
  let content = '';
  return {
    isTTY,
    write(chunk) {
      content += String(chunk);
      return true;
    },
    read() {
      return content;
    },
  };
};

describe('CLI (index.js)', () => {
  it('parses duration shorthand and plain seconds while rejecting invalid values', () => {
    expect(parseDurationFlag('1500')).toBe(1500);
    expect(parseDurationFlag('25m')).toBe(1500);
    expect(parseDurationFlag('1h30m')).toBe(5400);
    expect(parseDurationFlag('1h 2m 3s')).toBe(3723);
    expect(parseDurationFlag('45S')).toBe(45);

    expect(() => parseDurationFlag('')).toThrow(/non-empty/);
    expect(() => parseDurationFlag('abc')).toThrow(/Invalid --duration/);
    expect(() => parseDurationFlag('0m')).toThrow(/greater than 0/);
  });

  it('parses CLI flags cleanly including --gradient, hours/minutes/seconds, and --metadata-only', () => {
    const parsed = parseCliArgs([
      '--duration',
      '25m',
      '--audio',
      'pink',
      '--breath',
      'box',
      '--gradient',
      'RADIAL',
      '--use-case',
      'pomodoro',
      '--fps',
      '24',
      '--volume',
      '0.8',
      '--no-chime',
      '--no-breath-cue',
      '--dry-run',
    ]);

    expect(parsed.mode).toBe('generate');
    expect(parsed.request).toMatchObject({
      totalSeconds: 1500,
      audioProfileId: 'pink',
      breathPatternId: 'box',
      gradientStyle: 'radial',
      useCaseId: 'pomodoro',
      fps: 24,
      volume: 0.8,
      includeEndChime: false,
      showBreathCue: false,
      dryRun: true,
    });

    const partsParsed = parseCliArgs(['--hours', '1', '--minutes', '15', '--metadata-only']);
    expect(partsParsed.request).toMatchObject({
      hours: 1,
      minutes: 15,
      skipVideo: true,
    });

    expect(() => parseCliArgs(['extra-arg'])).toThrow(/Unexpected positional/);
    expect(() => parseCliArgs(['--unknown-flag'])).toThrow();
    expect(() => parseCliArgs(['--duration', '10m', '--minutes', '10'])).toThrow(/not both/);
    expect(() => parseCliArgs(['--minutes', '12abc'])).toThrow(/must be an integer/);
    expect(() => parseCliArgs(['--volume', 'loud'])).toThrow(/finite number/);
  });

  it('handles Windows case-insensitive direct execution detection safely', () => {
    expect(isDirectExecution('', 'file:///C:/repo/index.js', 'win32')).toBe(false);
    expect(isDirectExecution('c:\\repo\\INDEX.JS', 'file:///C:/repo/index.js', 'win32')).toBe(true);
  });

  it('formats help, presets, and ASCII progress bar cleanly', () => {
    expect(formatHelpText()).toContain('Timekeeper');
    expect(formatHelpText()).toContain('--duration');
    expect(formatHelpText()).toContain('--gradient');

    const presets = formatPresetsText();
    expect(presets).toContain('brown');
    expect(presets).toContain('coherent');
    expect(presets).toContain('Gradient Styles (--gradient):');
    expect(presets).toContain('radial');
    expect(presets).toContain('pomodoro');

    expect(formatProgressBar(50, 'background')).toBe('[############------------]  50.0%  Gradient');
    expect(formatProgressBar(120, 'compose')).toBe('[########################] 100.0%  Encoding');
  });

  it('handles --help and --list-presets with exit code 0', async () => {
    const out1 = createMemoryStream();
    const err1 = createMemoryStream();
    const code1 = await runCli(['--help'], {
      stdout: out1,
      stderr: err1,
      attachSignals: false,
    });
    expect(code1).toBe(0);
    expect(out1.read()).toContain('Usage:');
    expect(err1.read()).toBe('');

    const out2 = createMemoryStream();
    const err2 = createMemoryStream();
    const code2 = await runCli(['--list-presets'], {
      stdout: out2,
      stderr: err2,
      attachSignals: false,
    });
    expect(code2).toBe(0);
    expect(out2.read()).toContain('Audio Profiles');
    expect(out2.read()).toContain('Gradient Styles');
    expect(err2.read()).toBe('');
  });

  it('runs timer generation, streams TTY progress, supports --json, and reports errors cleanly', async () => {
    const mockPackage = {
      dryRun: false,
      slug: '10m-brown-coherent-focus',
      totalSeconds: 600,
      durationHuman: '10 Minutes',
      gradientStyle: 'radial',
      videoPath: 'C:\\out\\10m-brown-coherent-focus.mp4',
      metadataPath: 'C:\\out\\10m-brown-coherent-focus.metadata.txt',
      elapsedMs: 1250,
    };

    const createMock = vi.fn(async (_req, opts) => {
      opts.onProgress?.({ stage: 'background', overallPercent: 5 });
      opts.onProgress?.({ stage: 'compose', overallPercent: 60 });
      return mockPackage;
    });

    const ttyOut = createMemoryStream(true);
    const err = createMemoryStream();
    const code = await runCli(['--duration', '10m', '--gradient', 'radial'], {
      stdout: ttyOut,
      stderr: err,
      createTimerPackageImpl: createMock,
      attachSignals: false,
    });

    expect(code).toBe(0);
    expect(ttyOut.read()).toContain('Gradient');
    expect(ttyOut.read()).toContain('100.0%');
    expect(ttyOut.read()).toContain('Timer package created (10 Minutes)');
    expect(ttyOut.read()).toContain('Gradient: radial');
    expect(err.read()).toBe('');

    const jsonOut = createMemoryStream(true);
    const jsonCode = await runCli(['--duration', '10m', '--json'], {
      stdout: jsonOut,
      stderr: err,
      createTimerPackageImpl: createMock,
      attachSignals: false,
    });
    expect(jsonCode).toBe(0);
    expect(JSON.parse(jsonOut.read())).toEqual(mockPackage);

    const failOut = createMemoryStream();
    const failErr = createMemoryStream();
    const failCode = await runCli(['--duration', 'bad'], {
      stdout: failOut,
      stderr: failErr,
      attachSignals: false,
    });
    expect(failCode).toBe(1);
    expect(failErr.read()).toContain('Error: Invalid --duration');
  });
});
