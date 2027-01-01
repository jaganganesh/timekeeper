import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_PROFILES } from '../configuration.js';
import { buildAudioSpec, buildChimeChain, renderAudioTrack } from '../services/audioService.js';

const tempDirs = [];

const createTempDir = async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'timekeeper-audio-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('audioService', () => {
  it('validates duration, audio profile, sample rate, volume, and input offset', () => {
    expect(() => buildAudioSpec({ totalSeconds: 0 })).toThrow(/positive integer/);
    expect(() => buildAudioSpec({ totalSeconds: 90000 })).toThrow(/cannot exceed/);
    expect(() => buildAudioSpec({ totalSeconds: 60, audioProfileId: 'unknown' })).toThrow(
      /Unknown audioProfileId/,
    );
    expect(() => buildAudioSpec({ totalSeconds: 60, sampleRate: 1000 })).toThrow(/sampleRate/);
    expect(() => buildAudioSpec({ totalSeconds: 60, volume: 0 })).toThrow(/volume/);
    expect(() => buildAudioSpec({ totalSeconds: 60, inputOffset: -1 })).toThrow(/inputOffset/);
  });

  it('builds valid FFmpeg filter graphs for every configured audio profile', () => {
    for (const profileId of Object.keys(AUDIO_PROFILES)) {
      const spec = buildAudioSpec({
        totalSeconds: 600,
        audioProfileId: profileId,
        includeEndChime: true,
      });

      expect(spec.inputs).toEqual([]);
      expect(spec.mapLabel).toBe('[aout]');
      expect(spec.filterComplex).toContain('[bed]');
      expect(spec.filterComplex).toContain('[chime]');
      expect(spec.filterComplex).toContain('normalize=0');
      expect(spec.filterComplex).toContain('alimiter=limit=0.95');
    }
  });

  it('uses 65 Hz double low-pass for black noise and omits fades/chime for silent no-chime mode', () => {
    const black = buildAudioSpec({
      totalSeconds: 300,
      audioProfileId: 'black',
      includeEndChime: false,
    });
    expect(black.filterComplex).toContain('lowpass=f=65,lowpass=f=65');
    expect(black.mapLabel).toBe('[bed]');
    expect(black.chime).toBeNull();

    const silent = buildAudioSpec({
      totalSeconds: 120,
      audioProfileId: 'silent',
      includeEndChime: false,
    });
    expect(silent.filterComplex).toContain('anullsrc=r=48000:cl=stereo');
    expect(silent.filterComplex).not.toContain('afade=');
    expect(silent.mapLabel).toBe('[bed]');
  });

  it('quotes aevalsrc expressions safely and aligns completion chime timing', () => {
    const standard = buildChimeChain({ totalSeconds: 600, sampleRate: 48000 });
    expect(standard.chimeStartSeconds).toBe(595);
    expect(standard.chimeDelayMs).toBe(595000);
    expect(standard.filterChain).toContain("aevalsrc='(");
    expect(standard.filterChain).toContain("min(1,t/0.03)':s=48000:d=4.5");
    expect(standard.filterChain).toContain('adelay=595000|595000');

    const veryShort = buildChimeChain({ totalSeconds: 2, sampleRate: 48000 });
    expect(veryShort.chimeStartSeconds).toBe(0);
    expect(veryShort.chimeDelayMs).toBe(0);
    expect(veryShort.filterChain).not.toContain('adelay=');
  });

  it('supports looped custom audio files with configurable input offset', () => {
    const spec = buildAudioSpec({
      totalSeconds: 180,
      customAudioPath: 'resources/audio/rain.mp3',
      includeEndChime: false,
      inputOffset: 2,
    });

    expect(spec.hasCustomAudio).toBe(true);
    expect(spec.inputs).toEqual([
      '-stream_loop',
      '-1',
      '-i',
      path.resolve('resources/audio/rain.mp3'),
    ]);
    expect(spec.filterComplex).toContain('[2:a]atrim=0:180');
  });

  it('invokes FFmpeg with expected arguments in renderAudioTrack', async () => {
    const dir = await createTempDir();
    const outPath = path.join(dir, 'track.m4a');
    const runMock = vi.fn().mockResolvedValue({ code: 0, stdout: '', stderr: '' });

    const result = await renderAudioTrack({
      outputPath: outPath,
      totalSeconds: 30,
      audioProfileId: 'ambient',
      includeEndChime: true,
      runFfmpegImpl: runMock,
    });

    expect(result.outputPath).toBe(path.resolve(outPath));
    expect(runMock).toHaveBeenCalledTimes(1);
    const [args, options] = runMock.mock.calls[0];
    expect(args).toContain('-filter_complex');
    expect(args).toContain('[aout]');
    expect(args).toContain(path.resolve(outPath));
    expect(options.totalDurationSeconds).toBe(30);

    await expect(renderAudioTrack({ outputPath: '', totalSeconds: 30 })).rejects.toThrow(
      /non-empty string/,
    );
  });
});
