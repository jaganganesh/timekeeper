import path from 'node:path';
import {
  AUDIO_PROFILES,
  BREATH_PATTERNS,
  DEFAULT_CONFIG,
  USE_CASE_PRESETS,
} from '../configuration.js';
import { checkFfmpegAvailable } from '../libraries/ffmpegLibrary.js';
import { buildAudioSpec } from '../services/audioService.js';
import { generateMetadataFile } from '../services/metadataService.js';
import { renderTimerVideo, validateVideoOptions } from '../services/videoService.js';
import { buildOutputFilePaths, fileExists } from '../utils/fileUtil.js';
import {
  formatCompactDuration,
  formatHumanDuration,
  parseDurationToSeconds,
} from '../utils/timeUtil.js';

const MAX_DURATION_SECONDS = 24 * 3600;

const resolveDurationSeconds = ({ totalSeconds, hours, minutes, seconds }) => {
  if (totalSeconds !== undefined) {
    if (!Number.isInteger(totalSeconds) || totalSeconds <= 0) {
      throw new Error('totalSeconds must be a positive integer.');
    }
    if (totalSeconds > MAX_DURATION_SECONDS) {
      throw new Error(`totalSeconds cannot exceed ${MAX_DURATION_SECONDS}.`);
    }
    return totalSeconds;
  }

  if (hours === undefined && minutes === undefined && seconds === undefined) {
    throw new Error('Duration is required. Provide totalSeconds or hours/minutes/seconds.');
  }

  return parseDurationToSeconds(hours ?? 0, minutes ?? 0, seconds ?? 0);
};

export const normalizeTimerRequest = (rawInput = {}) => {
  if (!rawInput || typeof rawInput !== 'object') {
    throw new Error('Timer request must be an object.');
  }

  const totalSeconds = resolveDurationSeconds(rawInput);

  const audioProfileId = rawInput.audioProfileId ?? DEFAULT_CONFIG.timer.audioProfile;
  const breathPatternId = rawInput.breathPatternId ?? DEFAULT_CONFIG.timer.breathPattern;
  const useCaseId = rawInput.useCaseId ?? DEFAULT_CONFIG.timer.useCase;

  if (!AUDIO_PROFILES[audioProfileId]) {
    throw new Error(`Unknown audioProfileId: "${audioProfileId}".`);
  }
  if (!BREATH_PATTERNS[breathPatternId]) {
    throw new Error(`Unknown breathPatternId: "${breathPatternId}".`);
  }
  if (!USE_CASE_PRESETS[useCaseId]) {
    throw new Error(`Unknown useCaseId: "${useCaseId}".`);
  }

  const skipVideo = Boolean(rawInput.skipVideo);
  const skipMetadata = Boolean(rawInput.skipMetadata);
  const dryRun = Boolean(rawInput.dryRun);

  if (skipVideo && skipMetadata) {
    throw new Error('Cannot skip both video rendering and metadata generation.');
  }

  const fontFamily = rawInput.fontFamily ?? DEFAULT_CONFIG.timer.fontFamily;
  const fontWeight = rawInput.fontWeight ?? DEFAULT_CONFIG.timer.fontWeight;
  if (typeof fontFamily !== 'string' || !fontFamily.trim()) {
    throw new Error('fontFamily must be a non-empty string.');
  }
  if (!Number.isInteger(fontWeight) || fontWeight < 100 || fontWeight > 900) {
    throw new Error('fontWeight must be an integer between 100 and 900.');
  }

  const validVideo = validateVideoOptions({
    totalSeconds,
    width: rawInput.width ?? DEFAULT_CONFIG.video.width,
    height: rawInput.height ?? DEFAULT_CONFIG.video.height,
    fps: rawInput.fps ?? DEFAULT_CONFIG.video.fps,
    crf: rawInput.crf ?? DEFAULT_CONFIG.video.crf,
    fontSize: rawInput.fontSize ?? DEFAULT_CONFIG.timer.fontSize,
    breathPatternId,
    gradientStyle: rawInput.gradientStyle,
    colorStart: rawInput.colorStart ?? DEFAULT_CONFIG.timer.colorStart,
    colorEnd: rawInput.colorEnd ?? DEFAULT_CONFIG.timer.colorEnd,
    textColor: rawInput.textColor,
  });

  const includeEndChime = rawInput.includeEndChime ?? DEFAULT_CONFIG.timer.includeEndChime;
  const showBreathCue = rawInput.showBreathCue ?? DEFAULT_CONFIG.timer.showBreathCue;
  const volume = rawInput.volume ?? 1;
  const sampleRate = rawInput.sampleRate ?? DEFAULT_CONFIG.video.sampleRate;
  const audioCodec = rawInput.audioCodec ?? DEFAULT_CONFIG.video.audioCodec;
  const audioBitrate = rawInput.audioBitrate ?? DEFAULT_CONFIG.video.audioBitrate;
  const customAudioPath =
    typeof rawInput.customAudioPath === 'string' && rawInput.customAudioPath.trim()
      ? path.resolve(rawInput.customAudioPath.trim())
      : '';
  const fontPath =
    typeof rawInput.fontPath === 'string' && rawInput.fontPath.trim()
      ? path.resolve(rawInput.fontPath.trim())
      : '';

  buildAudioSpec({
    totalSeconds,
    audioProfileId,
    includeEndChime,
    customAudioPath,
    sampleRate,
    audioCodec,
    audioBitrate,
    volume,
    inputOffset: 1,
  });

  const outputDir = rawInput.outputDir ?? DEFAULT_CONFIG.paths?.outputDir ?? 'resources/output';
  const fontsDir = rawInput.fontsDir ?? DEFAULT_CONFIG.paths.fontsDir;
  const durationCompact = formatCompactDuration(totalSeconds);
  const durationHuman = formatHumanDuration(totalSeconds);

  const paths = buildOutputFilePaths({
    outputDir,
    durationCompact,
    audioProfileId,
    breathPatternId,
    useCaseId,
    customSlug: rawInput.customSlug,
  });

  return {
    totalSeconds,
    durationCompact,
    durationHuman,
    audioProfileId,
    breathPatternId,
    gradientStyle: validVideo.gradientStyle,
    useCaseId,
    includeEndChime: Boolean(includeEndChime),
    showBreathCue: Boolean(showBreathCue),
    customTitle: typeof rawInput.customTitle === 'string' ? rawInput.customTitle.trim() : '',
    customAudioPath,
    fontPath,
    fontFamily: fontFamily.trim(),
    fontWeight,
    fontsDir,
    width: validVideo.width,
    height: validVideo.height,
    fps: validVideo.fps,
    crf: validVideo.crf,
    preset: rawInput.preset ?? DEFAULT_CONFIG.video.preset,
    videoCodec: rawInput.videoCodec ?? DEFAULT_CONFIG.video.videoCodec,
    audioCodec,
    audioBitrate,
    sampleRate,
    pixelFormat: rawInput.pixelFormat ?? DEFAULT_CONFIG.video.pixelFormat,
    fontSize: validVideo.fontSize,
    colorStart: validVideo.colorStart,
    colorEnd: validVideo.colorEnd,
    textColor: validVideo.textColor,
    cycleSeconds: validVideo.cycleSeconds,
    volume,
    ffmpegPath: rawInput.ffmpegPath,
    skipVideo,
    skipMetadata,
    dryRun,
    slug: paths.slug,
    outputDir: paths.outputDir,
    videoPath: paths.videoPath,
    metadataPath: paths.metadataPath,
  };
};

export const createTimerPackage = async (
  rawInput = {},
  {
    onProgress,
    signal,
    checkFfmpegAvailableImpl = checkFfmpegAvailable,
    renderTimerVideoImpl = renderTimerVideo,
    generateMetadataFileImpl = generateMetadataFile,
    fileExistsImpl = fileExists,
  } = {},
) => {
  if (signal?.aborted) {
    throw new Error('Timer generation aborted before start.');
  }

  const startedAt = Date.now();
  const request = normalizeTimerRequest(rawInput);

  if (request.customAudioPath && !(await fileExistsImpl(request.customAudioPath))) {
    throw new Error(`Custom audio file not found: "${request.customAudioPath}".`);
  }

  if (request.fontPath && !(await fileExistsImpl(request.fontPath))) {
    throw new Error(`Custom font file not found: "${request.fontPath}".`);
  }

  if (request.dryRun) {
    return {
      dryRun: true,
      request,
      slug: request.slug,
      totalSeconds: request.totalSeconds,
      durationHuman: request.durationHuman,
      gradientStyle: request.gradientStyle,
      videoPath: request.skipVideo ? null : request.videoPath,
      metadataPath: request.skipMetadata ? null : request.metadataPath,
      fontPath: request.fontPath || null,
      textColor: request.textColor,
      metadata: null,
      ffmpegVersion: null,
      elapsedMs: Date.now() - startedAt,
    };
  }

  let ffmpegVersion = null;
  let videoResult = null;

  if (!request.skipVideo) {
    const ffmpegInfo = await checkFfmpegAvailableImpl({ ffmpegPath: request.ffmpegPath });
    ffmpegVersion = ffmpegInfo.version;

    videoResult = await renderTimerVideoImpl({
      outputPath: request.videoPath,
      fontPath: request.fontPath,
      fontFamily: request.fontFamily,
      fontWeight: request.fontWeight,
      fontsDir: request.fontsDir,
      ffmpegPath: request.ffmpegPath,
      totalSeconds: request.totalSeconds,
      audioProfileId: request.audioProfileId,
      breathPatternId: request.breathPatternId,
      gradientStyle: request.gradientStyle,
      includeEndChime: request.includeEndChime,
      showBreathCue: request.showBreathCue,
      customAudioPath: request.customAudioPath,
      colorStart: request.colorStart,
      colorEnd: request.colorEnd,
      textColor: request.textColor,
      width: request.width,
      height: request.height,
      fps: request.fps,
      crf: request.crf,
      preset: request.preset,
      videoCodec: request.videoCodec,
      audioCodec: request.audioCodec,
      audioBitrate: request.audioBitrate,
      sampleRate: request.sampleRate,
      pixelFormat: request.pixelFormat,
      fontSize: request.fontSize,
      volume: request.volume,
      onProgress,
      signal,
    });
  }

  let metadataResult = null;

  if (!request.skipMetadata) {
    metadataResult = await generateMetadataFileImpl({
      metadataPath: request.metadataPath,
      videoPath: request.videoPath,
      totalSeconds: request.totalSeconds,
      audioProfileId: request.audioProfileId,
      breathPatternId: request.breathPatternId,
      useCaseId: request.useCaseId,
      includeEndChime: request.includeEndChime,
      showBreathCue: request.showBreathCue,
      customTitle: request.customTitle,
      colorStart: request.colorStart,
      colorEnd: request.colorEnd,
      fontFamily: request.fontFamily,
      fontWeight: request.fontWeight,
      width: request.width,
      height: request.height,
      fps: request.fps,
    });
  }

  return {
    dryRun: false,
    request,
    slug: request.slug,
    totalSeconds: request.totalSeconds,
    durationHuman: request.durationHuman,
    gradientStyle: videoResult ? videoResult.gradientStyle : request.gradientStyle,
    videoPath: videoResult ? videoResult.outputPath : null,
    metadataPath: metadataResult ? metadataResult.metadataPath : null,
    fontPath: videoResult ? videoResult.fontPath : request.fontPath || null,
    textColor: videoResult ? videoResult.textColor : request.textColor,
    metadata: metadataResult ? metadataResult.bundle : null,
    ffmpegVersion,
    elapsedMs: Date.now() - startedAt,
  };
};
