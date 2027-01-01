import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import {
  checkFfmpegAvailable,
  escapeDrawtextText,
  parseFfmpegTimeToSeconds,
  resolveFfmpegBinary,
  runFfmpeg,
} from '../libraries/ffmpegLibrary.js';

const createMockChild = () => {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill = vi.fn();
  return child;
};

describe('ffmpegLibrary', () => {
  it('resolves custom binary path or falls back to default ffmpeg', () => {
    expect(resolveFfmpegBinary(' C:\\ffmpeg\\bin\\ffmpeg.exe ')).toBe(
      'C:\\ffmpeg\\bin\\ffmpeg.exe',
    );
    expect(resolveFfmpegBinary('')).toBe(process.env.FFMPEG_PATH?.trim() || 'ffmpeg');
  });

  it('parses FFmpeg progress timestamps and ignores N/A or negative times', () => {
    expect(parseFfmpegTimeToSeconds('frame= 120 fps=30 time=00:00:04.50 bitrate=512kbits/s')).toBe(
      4.5,
    );
    expect(parseFfmpegTimeToSeconds('time=01:30:05.25 speed=2.1x')).toBe(5405.25);
    expect(parseFfmpegTimeToSeconds('time=N/A')).toBeNull();
    expect(parseFfmpegTimeToSeconds('time=-00:00:00.50')).toBeNull();
    expect(parseFfmpegTimeToSeconds(null)).toBeNull();
  });

  it('escapes drawtext literal strings safely for normal expansion and rejects non-strings', () => {
    expect(escapeDrawtextText("Inhale: 100% \\ 'calm'\nnow")).toBe(
      "Inhale\\: 100\\% \\\\ \\'calm\\' now",
    );
    expect(() => escapeDrawtextText(42)).toThrow(/must be a string/);
  });

  it('streams CR-delimited progress updates across chunks and resolves on exit code 0', async () => {
    const child = createMockChild();
    const spawnMock = vi.fn(() => child);
    const progressEvents = [];

    const promise = runFfmpeg(['-i', 'in.mp4', 'out.mp4'], {
      spawnImpl: spawnMock,
      totalDurationSeconds: 10,
      onProgress: (event) => progressEvents.push(event),
    });

    child.stderr.write('frame= 75 time=00:00:');
    child.stderr.write('02.50 speed=2x\rframe= 305 time=00:00:10.20 speed=2x\r');
    child.stderr.end();
    child.stdout.end();
    child.emit('close', 0);

    const result = await promise;
    expect(result.code).toBe(0);
    expect(spawnMock).toHaveBeenCalledWith(
      expect.any(String),
      ['-i', 'in.mp4', 'out.mp4'],
      expect.objectContaining({ shell: false, windowsHide: true }),
    );
    expect(progressEvents).toEqual([
      expect.objectContaining({ currentSeconds: 2.5, totalSeconds: 10, percent: 25 }),
      expect.objectContaining({ currentSeconds: 10.2, totalSeconds: 10, percent: 100 }),
    ]);
  });

  it('rejects cleanly on invalid args, ENOENT, non-zero exit, and AbortSignal', async () => {
    await expect(runFfmpeg([])).rejects.toThrow(/non-empty array/);
    await expect(runFfmpeg(['-version', 123])).rejects.toThrow(/non-empty array/);

    const preAborted = new AbortController();
    preAborted.abort();
    await expect(runFfmpeg(['-version'], { signal: preAborted.signal })).rejects.toThrow(
      /aborted before start/,
    );

    const missingChild = createMockChild();
    const enoentPromise = runFfmpeg(['-version'], { spawnImpl: () => missingChild });
    const enoentErr = Object.assign(new Error('spawn ffmpeg ENOENT'), { code: 'ENOENT' });
    missingChild.emit('error', enoentErr);
    await expect(enoentPromise).rejects.toThrow(/winget install Gyan\.FFmpeg/);

    const failChild = createMockChild();
    const failPromise = runFfmpeg(['-bad'], { spawnImpl: () => failChild });
    failChild.stderr.write('Unrecognized option bad');
    failChild.emit('close', 1);
    await expect(failPromise).rejects.toThrow(/exited with code 1: Unrecognized option bad/);

    const abortController = new AbortController();
    const activeChild = createMockChild();
    const abortPromise = runFfmpeg(['-i', 'a', 'b'], {
      spawnImpl: () => activeChild,
      signal: abortController.signal,
    });
    abortController.abort();
    await expect(abortPromise).rejects.toThrow(/was aborted/);
    expect(activeChild.kill).toHaveBeenCalledWith('SIGTERM');
  });

  it('checks FFmpeg availability and returns the parsed version header', async () => {
    const child = createMockChild();
    const promise = checkFfmpegAvailable({ spawnImpl: () => child });

    child.stdout.write(
      'ffmpeg version 7.1-essentials_build Copyright (c) FFmpeg\r\nconfiguration:',
    );
    child.stdout.end();
    child.stderr.end();
    child.emit('close', 0);

    const info = await promise;
    expect(info.available).toBe(true);
    expect(info.version).toBe('ffmpeg version 7.1-essentials_build Copyright (c) FFmpeg');
  });
});
