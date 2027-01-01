import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BREATH_PATTERNS, DEFAULT_CONFIG } from '../configuration.js';
import { escapeDrawtextText, runFfmpeg } from '../libraries/ffmpegLibrary.js';
import { ensureGoogleFont } from '../libraries/fontLibrary.js';
import {
  getContrastingTextColor,
  hexToRgb,
  normalizeHexColor,
  toFfmpegHex,
} from '../utils/colorUtil.js';
import { ensureDirectory, escapeFfmpegFilterPath } from '../utils/fileUtil.js';
import { getBreathCycleSeconds } from '../utils/timeUtil.js';
import { buildAudioSpec } from './audioService.js';

const MAX_DURATION_SECONDS = 24 * 3600;
const END_HOLD_SECONDS = 1;
const GRADIENT_SOURCE_WIDTH = 64;
const GRADIENT_SOURCE_HEIGHT = 36;

export const GRADIENT_STYLES = Object.freeze({
  vertical: 'Y/H',
  horizontal: 'X/W',
  diagonal: '((X/W)+(Y/H))/2',
  radial: 'min(1,sqrt(pow((X-W/2)/(W/2),2)+pow((Y-H/2)/(H/2),2)))',
});

const DEFAULT_GRADIENT_STYLE = 'vertical';

const round3 = (value) => Number(value.toFixed(3));

const assertEvenDimension = (value, label) => {
  if (!Number.isInteger(value) || value < 160 || value > 7680 || value % 2 !== 0) {
    throw new Error(`${label} must be an even integer between 160 and 7680.`);
  }
};

export const validateVideoOptions = ({
  totalSeconds,
  width = DEFAULT_CONFIG.video.width,
  height = DEFAULT_CONFIG.video.height,
  fps = DEFAULT_CONFIG.video.fps,
  crf = DEFAULT_CONFIG.video.crf,
  fontSize = DEFAULT_CONFIG.timer.fontSize,
  breathPatternId = DEFAULT_CONFIG.timer.breathPattern,
  gradientStyle = DEFAULT_GRADIENT_STYLE,
  colorStart = DEFAULT_CONFIG.timer.colorStart,
  colorEnd = DEFAULT_CONFIG.timer.colorEnd,
  textColor,
} = {}) => {
  if (!Number.isInteger(totalSeconds) || totalSeconds <= 0) {
    throw new Error('totalSeconds must be a positive integer.');
  }
  if (totalSeconds > MAX_DURATION_SECONDS) {
    throw new Error(`totalSeconds cannot exceed ${MAX_DURATION_SECONDS}.`);
  }

  assertEvenDimension(width, 'width');
  assertEvenDimension(height, 'height');

  if (!Number.isInteger(fps) || fps < 1 || fps > 120) {
    throw new Error('fps must be an integer between 1 and 120.');
  }
  if (!Number.isInteger(crf) || crf < 0 || crf > 51) {
    throw new Error('crf must be an integer between 0 and 51.');
  }
  if (!Number.isInteger(fontSize) || fontSize < 24 || fontSize > 600) {
    throw new Error('fontSize must be an integer between 24 and 600.');
  }

  if (typeof breathPatternId !== 'string' || !Object.hasOwn(BREATH_PATTERNS, breathPatternId)) {
    throw new Error(`Unknown breathPatternId: "${breathPatternId}".`);
  }
  const breathPattern = BREATH_PATTERNS[breathPatternId];

  if (typeof gradientStyle !== 'string' || !Object.hasOwn(GRADIENT_STYLES, gradientStyle)) {
    throw new Error(
      `Unknown gradientStyle: "${gradientStyle}". Expected one of: ${Object.keys(GRADIENT_STYLES).join(', ')}.`,
    );
  }

  const normalizedStart = normalizeHexColor(colorStart);
  const normalizedEnd = normalizeHexColor(colorEnd);
  const resolvedTextColor =
    typeof textColor === 'string' && textColor.trim()
      ? normalizeHexColor(textColor)
      : getContrastingTextColor(normalizedStart, normalizedEnd);

  return {
    totalSeconds,
    width,
    height,
    fps,
    crf,
    fontSize,
    breathPattern,
    gradientStyle,
    cycleSeconds: getBreathCycleSeconds(breathPattern),
    colorStart: normalizedStart,
    colorEnd: normalizedEnd,
    textColor: resolvedTextColor,
  };
};

export const buildBreathWaveExpression = (pattern) => {
  const cycle = getBreathCycleSeconds(pattern);
  const inhaleEnd = round3(pattern.inhaleSeconds);
  const holdInEnd = round3(inhaleEnd + pattern.holdInSeconds);
  const exhaleEnd = round3(holdInEnd + pattern.exhaleSeconds);

  const u = `mod(T,${cycle})`;
  const inhaleExpr = `0.5*(1-cos(PI*${u}/${inhaleEnd}))`;
  const exhaleExpr = `0.5*(1+cos(PI*(${u}-${holdInEnd})/${round3(pattern.exhaleSeconds)}))`;

  const afterHoldIn = `if(lt(${u},${exhaleEnd}),${exhaleExpr},0)`;
  const afterInhale =
    pattern.holdInSeconds > 0 ? `if(lt(${u},${holdInEnd}),1,${afterHoldIn})` : afterHoldIn;

  return `if(lt(${u},${inhaleEnd}),${inhaleExpr},${afterInhale})`;
};

export const buildGradientPass1Args = ({
  outputPath,
  colorStart = DEFAULT_CONFIG.timer.colorStart,
  colorEnd = DEFAULT_CONFIG.timer.colorEnd,
  breathPatternId = DEFAULT_CONFIG.timer.breathPattern,
  gradientStyle = DEFAULT_GRADIENT_STYLE,
  width = DEFAULT_CONFIG.video.width,
  height = DEFAULT_CONFIG.video.height,
  fps = DEFAULT_CONFIG.video.fps,
  videoCodec = DEFAULT_CONFIG.video.videoCodec,
  pixelFormat = DEFAULT_CONFIG.video.pixelFormat,
} = {}) => {
  if (typeof outputPath !== 'string' || !outputPath.trim()) {
    throw new Error('outputPath must be a non-empty string.');
  }

  const valid = validateVideoOptions({
    totalSeconds: 60,
    width,
    height,
    fps,
    breathPatternId,
    gradientStyle,
    colorStart,
    colorEnd,
  });

  const startRgb = hexToRgb(valid.colorStart);
  const endRgb = hexToRgb(valid.colorEnd);
  const pulse = buildBreathWaveExpression(valid.breathPattern);
  const spatial = GRADIENT_STYLES[valid.gradientStyle];
  const mix = `(0.35*(${pulse})+0.65*(${spatial}))`;

  const channelExpr = (from, to) => (from === to ? `${from}` : `${from}+(${to - from})*${mix}`);

  const geq = `geq=r='${channelExpr(startRgb.r, endRgb.r)}':g='${channelExpr(startRgb.g, endRgb.g)}':b='${channelExpr(startRgb.b, endRgb.b)}'`;

  const filterGraph = [
    `color=c=black:s=${GRADIENT_SOURCE_WIDTH}x${GRADIENT_SOURCE_HEIGHT}:r=${valid.fps}:d=${valid.cycleSeconds}`,
    'format=rgb24',
    geq,
    `scale=${valid.width}:${valid.height}:flags=bilinear`,
    `format=${pixelFormat}`,
  ].join(',');

  return {
    cycleSeconds: valid.cycleSeconds,
    gradientStyle: valid.gradientStyle,
    args: [
      '-y',
      '-f',
      'lavfi',
      '-i',
      filterGraph,
      '-t',
      String(valid.cycleSeconds),
      '-c:v',
      videoCodec,
      '-preset',
      'ultrafast',
      '-crf',
      '14',
      '-pix_fmt',
      pixelFormat,
      '-an',
      path.resolve(outputPath),
    ],
  };
};

const formatCenteredX = (offset) => {
  if (offset === 0) {
    return '(w-text_w)/2';
  }
  return offset > 0 ? `(w-text_w)/2+${offset}` : `(w-text_w)/2-${Math.abs(offset)}`;
};

export const buildCountdownDrawtext = ({
  totalSeconds,
  fontPath,
  fontSize = DEFAULT_CONFIG.timer.fontSize,
  textColor = DEFAULT_CONFIG.timer.textColor,
  showHours = totalSeconds >= 3600,
}) => {
  if (!Number.isInteger(totalSeconds) || totalSeconds <= 0) {
    throw new Error('totalSeconds must be a positive integer.');
  }

  const escapedFont = escapeFfmpegFilterPath(fontPath);
  const fg = toFfmpegHex(textColor);
  const shadow = toFfmpegHex('#000000', 0.35);

  const rem = `max(0\\,${totalSeconds}-floor(t))`;
  const h1 = `%{eif\\:floor(floor(${rem}/3600)/10)\\:d\\:1}`;
  const h2 = `%{eif\\:mod(floor(${rem}/3600)\\,10)\\:d\\:1}`;
  const m1 = `%{eif\\:floor(mod(floor(${rem}/60)\\,60)/10)\\:d\\:1}`;
  const m2 = `%{eif\\:mod(floor(${rem}/60)\\,10)\\:d\\:1}`;
  const s1 = `%{eif\\:floor(mod(${rem}\\,60)/10)\\:d\\:1}`;
  const s2 = `%{eif\\:mod(${rem}\\,10)\\:d\\:1}`;

  const digitStep = Math.round(fontSize * 0.68);
  const colonGap = Math.round(fontSize * 0.5);
  const halfDigit = Math.round(digitStep / 2);

  const slots = showHours
    ? [
        { text: h1, offset: -(halfDigit + 2 * colonGap + digitStep) },
        { text: h2, offset: -(halfDigit + 2 * colonGap) },
        { text: '\\:', offset: -(halfDigit + colonGap) },
        { text: m1, offset: -halfDigit },
        { text: m2, offset: halfDigit },
        { text: '\\:', offset: halfDigit + colonGap },
        { text: s1, offset: halfDigit + 2 * colonGap },
        { text: s2, offset: halfDigit + 2 * colonGap + digitStep },
      ]
    : [
        { text: m1, offset: -(colonGap + digitStep) },
        { text: m2, offset: -colonGap },
        { text: '\\:', offset: 0 },
        { text: s1, offset: colonGap },
        { text: s2, offset: colonGap + digitStep },
      ];

  return slots
    .map(({ text, offset }) =>
      [
        `drawtext=fontfile='${escapedFont}'`,
        `text='${text}'`,
        `fontsize=${fontSize}`,
        `fontcolor=${fg}`,
        `shadowcolor=${shadow}`,
        'shadowx=0',
        'shadowy=4',
        `x=${formatCenteredX(offset)}`,
        'y=(h-text_h)/2',
      ].join(':'),
    )
    .join(',');
};

export const buildBreathCueFilters = ({
  breathPattern,
  fontPath,
  fontSize = DEFAULT_CONFIG.timer.fontSize,
  textColor = DEFAULT_CONFIG.timer.textColor,
  totalSeconds,
}) => {
  const cycle = getBreathCycleSeconds(breathPattern);
  const escapedFont = escapeFfmpegFilterPath(fontPath);
  const cueSize = Math.max(20, Math.round(fontSize * 0.22));
  const cueColor = toFfmpegHex(textColor, 0.72);
  const yOffset = Math.round(fontSize * 0.78);

  const phases = [];
  let cursor = 0;

  const pushPhase = (label, duration) => {
    if (duration <= 0) {
      return;
    }
    const start = round3(cursor);
    const end = round3(cursor + duration);
    cursor = end;
    phases.push({ label, start, end });
  };

  pushPhase('Inhale', breathPattern.inhaleSeconds);
  pushPhase('Hold', breathPattern.holdInSeconds);
  pushPhase('Exhale', breathPattern.exhaleSeconds);
  pushPhase('Hold', breathPattern.holdOutSeconds);

  const endGate =
    Number.isInteger(totalSeconds) && totalSeconds > 0 ? `lt(t\\,${totalSeconds})*` : '';

  return phases.map(({ label, start, end }) => {
    const escapedLabel = escapeDrawtextText(label);
    const enable = `${endGate}gte(mod(t\\,${cycle})\\,${start})*lt(mod(t\\,${cycle})\\,${end})`;
    return [
      `drawtext=fontfile='${escapedFont}'`,
      `text='${escapedLabel}'`,
      `fontsize=${cueSize}`,
      `fontcolor=${cueColor}`,
      'x=(w-text_w)/2',
      `y=(h/2)+${yOffset}`,
      `enable='${enable}'`,
    ].join(':');
  });
};

export const buildComposePass2Args = ({
  cycleVideoPath,
  outputPath,
  fontPath,
  totalSeconds,
  audioProfileId = DEFAULT_CONFIG.timer.audioProfile,
  breathPatternId = DEFAULT_CONFIG.timer.breathPattern,
  gradientStyle = DEFAULT_GRADIENT_STYLE,
  includeEndChime = DEFAULT_CONFIG.timer.includeEndChime,
  showBreathCue = DEFAULT_CONFIG.timer.showBreathCue,
  customAudioPath = '',
  colorStart = DEFAULT_CONFIG.timer.colorStart,
  colorEnd = DEFAULT_CONFIG.timer.colorEnd,
  textColor,
  width = DEFAULT_CONFIG.video.width,
  height = DEFAULT_CONFIG.video.height,
  fps = DEFAULT_CONFIG.video.fps,
  crf = DEFAULT_CONFIG.video.crf,
  preset = DEFAULT_CONFIG.video.preset,
  videoCodec = DEFAULT_CONFIG.video.videoCodec,
  audioCodec = DEFAULT_CONFIG.video.audioCodec,
  audioBitrate = DEFAULT_CONFIG.video.audioBitrate,
  sampleRate = DEFAULT_CONFIG.video.sampleRate,
  pixelFormat = DEFAULT_CONFIG.video.pixelFormat,
  fontSize = DEFAULT_CONFIG.timer.fontSize,
  volume = 1,
} = {}) => {
  if (typeof cycleVideoPath !== 'string' || !cycleVideoPath.trim()) {
    throw new Error('cycleVideoPath must be a non-empty string.');
  }
  if (typeof outputPath !== 'string' || !outputPath.trim()) {
    throw new Error('outputPath must be a non-empty string.');
  }

  const valid = validateVideoOptions({
    totalSeconds,
    width,
    height,
    fps,
    crf,
    fontSize,
    breathPatternId,
    gradientStyle,
    colorStart,
    colorEnd,
    textColor,
  });

  const renderDurationSeconds = Math.min(
    MAX_DURATION_SECONDS,
    valid.totalSeconds + END_HOLD_SECONDS,
  );

  const audioSpec = buildAudioSpec({
    totalSeconds: renderDurationSeconds,
    audioProfileId,
    includeEndChime,
    customAudioPath,
    sampleRate,
    audioCodec,
    audioBitrate,
    volume,
    inputOffset: 1,
  });

  const videoFilters = [
    `[0:v]trim=0:${renderDurationSeconds}`,
    'setpts=PTS-STARTPTS',
    buildCountdownDrawtext({
      totalSeconds: valid.totalSeconds,
      fontPath,
      fontSize: valid.fontSize,
      textColor: valid.textColor,
    }),
  ];

  if (showBreathCue) {
    videoFilters.push(
      ...buildBreathCueFilters({
        breathPattern: valid.breathPattern,
        fontPath,
        fontSize: valid.fontSize,
        textColor: valid.textColor,
        totalSeconds: valid.totalSeconds,
      }),
    );
  }

  const videoGraph = `${videoFilters.join(',')}[vout]`;
  const filterComplex = `${videoGraph};${audioSpec.filterComplex}`;

  const args = [
    '-y',
    '-stream_loop',
    '-1',
    '-i',
    path.resolve(cycleVideoPath),
    ...audioSpec.inputs,
    '-filter_complex',
    filterComplex,
    '-map',
    '[vout]',
    '-map',
    audioSpec.mapLabel,
    '-t',
    String(renderDurationSeconds),
    '-r',
    String(valid.fps),
    '-c:v',
    videoCodec,
    '-preset',
    preset,
    '-crf',
    String(valid.crf),
    '-pix_fmt',
    pixelFormat,
    '-c:a',
    audioSpec.audioCodec,
    '-b:a',
    audioSpec.audioBitrate,
    '-ar',
    String(audioSpec.sampleRate),
    '-movflags',
    '+faststart',
    path.resolve(outputPath),
  ];

  return {
    args,
    audioSpec,
    textColor: valid.textColor,
    cycleSeconds: valid.cycleSeconds,
    gradientStyle: valid.gradientStyle,
    renderDurationSeconds,
  };
};

export const renderTimerVideo = async ({
  outputPath,
  fontPath,
  fontFamily = DEFAULT_CONFIG.timer.fontFamily,
  fontWeight = DEFAULT_CONFIG.timer.fontWeight,
  fontsDir = DEFAULT_CONFIG.paths.fontsDir,
  ffmpegPath,
  onProgress,
  signal,
  runFfmpegImpl = runFfmpeg,
  ensureGoogleFontImpl = ensureGoogleFont,
  ...videoOptions
} = {}) => {
  if (typeof outputPath !== 'string' || !outputPath.trim()) {
    throw new Error('outputPath must be a non-empty string.');
  }

  const validVideo = validateVideoOptions(videoOptions);
  const renderDurationSeconds = Math.min(
    MAX_DURATION_SECONDS,
    validVideo.totalSeconds + END_HOLD_SECONDS,
  );

  buildAudioSpec({
    totalSeconds: renderDurationSeconds,
    audioProfileId: videoOptions.audioProfileId,
    includeEndChime: videoOptions.includeEndChime,
    customAudioPath: videoOptions.customAudioPath,
    sampleRate: videoOptions.sampleRate,
    audioCodec: videoOptions.audioCodec,
    audioBitrate: videoOptions.audioBitrate,
    volume: videoOptions.volume,
    inputOffset: 1,
  });

  const resolvedOutput = path.resolve(outputPath);
  await ensureDirectory(path.dirname(resolvedOutput));

  const resolvedFontPath =
    typeof fontPath === 'string' && fontPath.trim()
      ? path.resolve(fontPath.trim())
      : (await ensureGoogleFontImpl({ fontFamily, weight: fontWeight, fontsDir })).fontPath;

  const tempCyclePath = path.join(
    os.tmpdir(),
    `timekeeper-cycle-${process.pid}-${crypto.randomUUID()}.mp4`,
  );

  try {
    const pass1 = buildGradientPass1Args({
      outputPath: tempCyclePath,
      colorStart: videoOptions.colorStart,
      colorEnd: videoOptions.colorEnd,
      breathPatternId: videoOptions.breathPatternId,
      gradientStyle: videoOptions.gradientStyle,
      width: videoOptions.width,
      height: videoOptions.height,
      fps: videoOptions.fps,
      videoCodec: videoOptions.videoCodec,
      pixelFormat: videoOptions.pixelFormat,
    });

    await runFfmpegImpl(pass1.args, {
      ffmpegPath,
      totalDurationSeconds: pass1.cycleSeconds,
      signal,
      onProgress:
        typeof onProgress === 'function'
          ? (event) =>
              onProgress({
                ...event,
                stage: 'background',
                overallPercent:
                  event.percent !== null ? Number((event.percent * 0.05).toFixed(1)) : null,
              })
          : undefined,
    });

    const pass2 = buildComposePass2Args({
      ...videoOptions,
      cycleVideoPath: tempCyclePath,
      outputPath: resolvedOutput,
      fontPath: resolvedFontPath,
    });

    await runFfmpegImpl(pass2.args, {
      ffmpegPath,
      totalDurationSeconds: pass2.renderDurationSeconds,
      signal,
      onProgress:
        typeof onProgress === 'function'
          ? (event) =>
              onProgress({
                ...event,
                stage: 'compose',
                overallPercent:
                  event.percent !== null ? Number((5 + event.percent * 0.95).toFixed(1)) : null,
              })
          : undefined,
    });

    return {
      outputPath: resolvedOutput,
      fontPath: resolvedFontPath,
      textColor: pass2.textColor,
      cycleSeconds: pass2.cycleSeconds,
      gradientStyle: pass2.gradientStyle,
      renderDurationSeconds: pass2.renderDurationSeconds,
    };
  } finally {
    await fs.unlink(tempCyclePath).catch(() => {});
  }
};
