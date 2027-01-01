import path from 'node:path';
import {
  AUDIO_PROFILES,
  BREATH_PATTERNS,
  CHANNEL_CONFIG,
  DEFAULT_CONFIG,
  USE_CASE_PRESETS,
} from '../configuration.js';
import { buildYoutubeMetadataBundle } from '../libraries/youtubeLibrary.js';
import { normalizeHexColor } from '../utils/colorUtil.js';
import { writeTextFileAtomic } from '../utils/fileUtil.js';
import { formatHumanDuration } from '../utils/timeUtil.js';

const SECTION_DIVIDER = '========================================================================';

const assertValidBundle = (bundle) => {
  if (!bundle || typeof bundle !== 'object') {
    throw new Error('bundle must be a valid metadata object.');
  }
  if (typeof bundle.title !== 'string' || !bundle.title.trim()) {
    throw new Error('bundle.title must be a non-empty string.');
  }
  if (typeof bundle.description !== 'string' || !bundle.description.trim()) {
    throw new Error('bundle.description must be a non-empty string.');
  }
  if (!Array.isArray(bundle.tags) || !Array.isArray(bundle.hashtags)) {
    throw new Error('bundle.tags and bundle.hashtags must be arrays.');
  }
};

export const formatMetadataDocument = ({ bundle, videoFileName = '', renderSummary = {} } = {}) => {
  assertValidBundle(bundle);

  const tagsCsv = typeof bundle.tagsCsv === 'string' ? bundle.tagsCsv : bundle.tags.join(', ');
  const hashtagsLine = bundle.hashtags.join(' ');
  const category =
    typeof bundle.category === 'string' && bundle.category.trim()
      ? bundle.category.trim()
      : 'Education';
  const pinnedComment = typeof bundle.pinnedComment === 'string' ? bundle.pinnedComment.trim() : '';

  const lines = [
    SECTION_DIVIDER,
    `${CHANNEL_CONFIG.name.toUpperCase()} — YOUTUBE UPLOAD METADATA`,
    SECTION_DIVIDER,
    '',
    `[TITLE] (${bundle.title.length}/100 chars)`,
    bundle.title,
    '',
    '[CATEGORY]',
    category,
    '',
    `[DESCRIPTION] (${bundle.description.length}/5000 chars)`,
    bundle.description,
    '',
    `[TAGS] (${tagsCsv.length}/500 chars)`,
    tagsCsv,
    '',
    '[HASHTAGS]',
    hashtagsLine,
    '',
    '[PINNED COMMENT]',
    pinnedComment,
    '',
    SECTION_DIVIDER,
    'RENDER SUMMARY',
    SECTION_DIVIDER,
  ];

  const summaryEntries = [
    ['Video File', videoFileName || '(not specified)'],
    ['Duration', renderSummary.durationLabel],
    ['Resolution', renderSummary.resolution],
    ['Audio Profile', renderSummary.audioLabel],
    ['Breath Pattern', renderSummary.breathLabel],
    ['Use Case', renderSummary.useCaseLabel],
    ['Gradient', renderSummary.gradient],
    ['Font', renderSummary.font],
    ['End Chime', renderSummary.endChime],
  ];

  for (const [label, value] of summaryEntries) {
    if (typeof value === 'string' && value.trim()) {
      lines.push(`${label}: ${value.trim()}`);
    }
  }

  return `${lines.join('\n')}\n`;
};

export const generateMetadataFile = async ({
  metadataPath,
  videoPath = '',
  totalSeconds,
  audioProfileId = DEFAULT_CONFIG.timer.audioProfile,
  breathPatternId = DEFAULT_CONFIG.timer.breathPattern,
  useCaseId = DEFAULT_CONFIG.timer.useCase,
  includeEndChime = DEFAULT_CONFIG.timer.includeEndChime,
  showBreathCue = DEFAULT_CONFIG.timer.showBreathCue,
  customTitle = '',
  colorStart = DEFAULT_CONFIG.timer.colorStart,
  colorEnd = DEFAULT_CONFIG.timer.colorEnd,
  fontFamily = DEFAULT_CONFIG.timer.fontFamily,
  fontWeight = DEFAULT_CONFIG.timer.fontWeight,
  width = DEFAULT_CONFIG.video.width,
  height = DEFAULT_CONFIG.video.height,
  fps = DEFAULT_CONFIG.video.fps,
  writeTextFileImpl = writeTextFileAtomic,
} = {}) => {
  if (typeof metadataPath !== 'string' || !metadataPath.trim()) {
    throw new Error('metadataPath must be a non-empty string.');
  }
  if (typeof writeTextFileImpl !== 'function') {
    throw new Error('writeTextFileImpl must be a function.');
  }

  const bundle = buildYoutubeMetadataBundle({
    totalSeconds,
    audioProfileId,
    breathPatternId,
    useCaseId,
    includeEndChime,
    showBreathCue,
    customTitle,
  });

  const startHex = normalizeHexColor(colorStart);
  const endHex = normalizeHexColor(colorEnd);
  const videoFileName =
    typeof videoPath === 'string' && videoPath.trim() ? path.basename(videoPath.trim()) : '';

  const renderSummary = {
    durationLabel: formatHumanDuration(totalSeconds),
    resolution: `${width}x${height} @ ${fps}fps`,
    audioLabel: AUDIO_PROFILES[audioProfileId].label,
    breathLabel: BREATH_PATTERNS[breathPatternId].label,
    useCaseLabel: USE_CASE_PRESETS[useCaseId].label,
    gradient: `${startHex} -> ${endHex}`,
    font: `${fontFamily} (${fontWeight})`,
    endChime: includeEndChime ? 'Enabled (gentle chime at 00:00)' : 'Disabled (silent finish)',
  };

  const content = formatMetadataDocument({
    bundle,
    videoFileName,
    renderSummary,
  });

  const resolvedPath = await writeTextFileImpl(metadataPath, content);

  return {
    metadataPath: resolvedPath,
    bundle,
    content,
  };
};
