import path from 'node:path';
import { AUDIO_PROFILES, DEFAULT_CONFIG } from '../configuration.js';
import { runFfmpeg } from '../libraries/ffmpegLibrary.js';
import { ensureDirectory } from '../utils/fileUtil.js';

const MAX_DURATION_SECONDS = 24 * 3600;
const CHIME_LEAD_SECONDS = 5;
const CHIME_RING_SECONDS = 4.5;

const round3 = (value) => Number(value.toFixed(3));

const assertValidOptions = ({ totalSeconds, audioProfileId, sampleRate, volume, inputOffset }) => {
  if (!Number.isInteger(totalSeconds) || totalSeconds <= 0) {
    throw new Error('totalSeconds must be a positive integer.');
  }
  if (totalSeconds > MAX_DURATION_SECONDS) {
    throw new Error(`totalSeconds cannot exceed ${MAX_DURATION_SECONDS}.`);
  }
  if (!AUDIO_PROFILES[audioProfileId]) {
    throw new Error(`Unknown audioProfileId: "${audioProfileId}".`);
  }
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000) {
    throw new Error('sampleRate must be an integer between 8000 and 192000.');
  }
  if (!Number.isFinite(volume) || volume <= 0 || volume > 2) {
    throw new Error('volume must be a finite number between 0 (exclusive) and 2.');
  }
  if (!Number.isInteger(inputOffset) || inputOffset < 0) {
    throw new Error('inputOffset must be a non-negative integer.');
  }
};

const buildBedSourceChain = ({ audioProfileId, totalSeconds, sampleRate, volume }) => {
  const baseFormat = `aformat=sample_rates=${sampleRate}:channel_layouts=stereo`;

  switch (audioProfileId) {
    case 'brown':
      return [
        `anoisesrc=color=brown:duration=${totalSeconds}:sample_rate=${sampleRate}:amplitude=0.45`,
        'lowpass=f=480',
        baseFormat,
        `volume=${round3(0.75 * volume)}`,
      ];
    case 'white':
      return [
        `anoisesrc=color=white:duration=${totalSeconds}:sample_rate=${sampleRate}:amplitude=0.18`,
        'highpass=f=120',
        'lowpass=f=3200',
        baseFormat,
        `volume=${round3(0.55 * volume)}`,
      ];
    case 'pink':
      return [
        `anoisesrc=color=pink:duration=${totalSeconds}:sample_rate=${sampleRate}:amplitude=0.28`,
        'highpass=f=80',
        'lowpass=f=1800',
        baseFormat,
        `volume=${round3(0.65 * volume)}`,
      ];
    case 'black':
      return [
        `anoisesrc=color=brown:duration=${totalSeconds}:sample_rate=${sampleRate}:amplitude=0.5`,
        'lowpass=f=65',
        'lowpass=f=65',
        baseFormat,
        `volume=${round3(0.85 * volume)}`,
      ];
    case 'ambient': {
      const droneExpr =
        '0.18*sin(2*PI*130.81*t)' +
        '+0.12*sin(2*PI*196.00*t)' +
        '+0.09*sin(2*PI*261.63*t)*(0.75+0.25*sin(2*PI*0.08*t))' +
        '+0.06*sin(2*PI*329.63*t)*(0.7+0.3*sin(2*PI*0.05*t))';
      return [
        `aevalsrc='${droneExpr}':s=${sampleRate}:d=${totalSeconds}`,
        'lowpass=f=900',
        baseFormat,
        `volume=${round3(0.85 * volume)}`,
      ];
    }
    case 'silent':
      return [
        `anullsrc=r=${sampleRate}:cl=stereo`,
        `atrim=0:${totalSeconds}`,
        'asetpts=PTS-STARTPTS',
      ];
    default:
      throw new Error(`Unsupported audioProfileId: "${audioProfileId}".`);
  }
};

export const buildChimeChain = ({ totalSeconds, sampleRate, volume = 1 }) => {
  const chimeDuration =
    totalSeconds >= CHIME_LEAD_SECONDS ? CHIME_RING_SECONDS : round3(Math.min(2, totalSeconds));
  const chimeStartSeconds =
    totalSeconds >= CHIME_LEAD_SECONDS
      ? totalSeconds - CHIME_LEAD_SECONDS
      : round3(Math.max(0, totalSeconds - chimeDuration));
  const chimeDelayMs = Math.round(chimeStartSeconds * 1000);

  const chimeExpr =
    '(0.28*sin(2*PI*528*t)+0.14*sin(2*PI*792*t)+0.08*sin(2*PI*1056*t))' +
    '*exp(-1.1*t)*min(1,t/0.03)';

  const filters = [
    `aevalsrc='${chimeExpr}':s=${sampleRate}:d=${chimeDuration}`,
    `aformat=sample_rates=${sampleRate}:channel_layouts=stereo`,
    `volume=${round3(0.85 * volume)}`,
  ];

  if (chimeDelayMs > 0) {
    filters.push(`adelay=${chimeDelayMs}|${chimeDelayMs}`);
  }

  return {
    chimeDuration,
    chimeStartSeconds,
    chimeDelayMs,
    filterChain: filters.join(','),
  };
};

export const buildAudioSpec = ({
  totalSeconds,
  audioProfileId = DEFAULT_CONFIG.timer.audioProfile,
  includeEndChime = DEFAULT_CONFIG.timer.includeEndChime,
  customAudioPath = '',
  sampleRate = DEFAULT_CONFIG.video.sampleRate,
  audioCodec = DEFAULT_CONFIG.video.audioCodec,
  audioBitrate = DEFAULT_CONFIG.video.audioBitrate,
  volume = 1,
  inputOffset = 0,
} = {}) => {
  assertValidOptions({ totalSeconds, audioProfileId, sampleRate, volume, inputOffset });

  const hasCustomAudio = typeof customAudioPath === 'string' && customAudioPath.trim().length > 0;
  const inputs = [];
  const filterParts = [];

  const fadeInSeconds = round3(Math.min(2, totalSeconds / 4));
  const fadeOutSeconds = round3(Math.min(3, totalSeconds / 4));
  const fadeOutStart = round3(Math.max(0, totalSeconds - fadeOutSeconds));

  if (hasCustomAudio) {
    inputs.push('-stream_loop', '-1', '-i', path.resolve(customAudioPath.trim()));
    const customChain = [
      `[${inputOffset}:a]atrim=0:${totalSeconds}`,
      'asetpts=PTS-STARTPTS',
      `aformat=sample_rates=${sampleRate}:channel_layouts=stereo`,
      `volume=${round3(volume)}`,
      `afade=t=in:st=0:d=${fadeInSeconds}`,
      `afade=t=out:st=${fadeOutStart}:d=${fadeOutSeconds}`,
    ];
    filterParts.push(`${customChain.join(',')}[bed]`);
  } else {
    const bedFilters = buildBedSourceChain({
      audioProfileId,
      totalSeconds,
      sampleRate,
      volume,
    });
    if (audioProfileId !== 'silent') {
      bedFilters.push(`afade=t=in:st=0:d=${fadeInSeconds}`);
      bedFilters.push(`afade=t=out:st=${fadeOutStart}:d=${fadeOutSeconds}`);
    }
    filterParts.push(`${bedFilters.join(',')}[bed]`);
  }

  let mapLabel = '[bed]';
  let chimeMeta = null;

  if (includeEndChime) {
    chimeMeta = buildChimeChain({ totalSeconds, sampleRate, volume });
    filterParts.push(`${chimeMeta.filterChain}[chime]`);
    filterParts.push(
      '[bed][chime]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[aout]',
    );
    mapLabel = '[aout]';
  }

  return {
    inputs,
    filterComplex: filterParts.join(';'),
    mapLabel,
    audioProfileId,
    includeEndChime: Boolean(includeEndChime),
    hasCustomAudio,
    chime: chimeMeta,
    sampleRate,
    audioCodec,
    audioBitrate,
    totalSeconds,
  };
};

export const renderAudioTrack = async ({
  outputPath,
  ffmpegPath,
  onProgress,
  signal,
  runFfmpegImpl = runFfmpeg,
  ...audioOptions
} = {}) => {
  if (typeof outputPath !== 'string' || !outputPath.trim()) {
    throw new Error('outputPath must be a non-empty string.');
  }

  const resolvedOutput = path.resolve(outputPath);
  await ensureDirectory(path.dirname(resolvedOutput));

  const spec = buildAudioSpec(audioOptions);
  const args = [
    '-y',
    ...spec.inputs,
    '-filter_complex',
    spec.filterComplex,
    '-map',
    spec.mapLabel,
    '-t',
    String(spec.totalSeconds),
    '-c:a',
    spec.audioCodec,
    '-b:a',
    spec.audioBitrate,
    '-ar',
    String(spec.sampleRate),
    resolvedOutput,
  ];

  await runFfmpegImpl(args, {
    ffmpegPath,
    onProgress,
    totalDurationSeconds: spec.totalSeconds,
    signal,
  });

  return {
    outputPath: resolvedOutput,
    spec,
  };
};
