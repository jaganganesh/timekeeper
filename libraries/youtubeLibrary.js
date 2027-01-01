import {
  AUDIO_PROFILES,
  BREATH_PATTERNS,
  CHANNEL_CONFIG,
  DEFAULT_CONFIG,
  USE_CASE_PRESETS,
} from '../configuration.js';
import { buildChapters, formatHumanDuration, getBreathCycleSeconds } from '../utils/timeUtil.js';

const MAX_TITLE_CHARS = 100;
const MAX_TAGS_CHARS = 500;
const MAX_DESCRIPTION_CHARS = 5000;
const MAX_HASHTAGS = 5;
const MIN_YOUTUBE_CHAPTERS = 3;

const USE_CASE_KEYWORDS = Object.freeze({
  focus: Object.freeze({
    titleTag: 'Deep Focus & Study',
    audioIntent: 'for studying',
    category: 'Education',
    hashtags: ['#DeepFocus', '#StudyTimer'],
    tags: ['deep focus timer', 'study timer', 'adhd focus timer', 'work timer', 'no distractions'],
  }),
  breathwork: Object.freeze({
    titleTag: 'Visual Breathwork & Calm',
    audioIntent: 'for relaxation',
    category: 'Howto & Style',
    hashtags: ['#Breathwork', '#CalmTimer'],
    tags: [
      'breathing timer',
      'visual breathwork',
      'anxiety relief breathing',
      'mindfulness timer',
      'calm countdown',
    ],
  }),
  sleep: Object.freeze({
    titleTag: 'Dark Screen Sleep Timer',
    audioIntent: 'for sleep',
    category: 'People & Blogs',
    hashtags: ['#SleepTimer', '#DarkScreen'],
    tags: [
      'sleep timer',
      'dark screen timer',
      'wind down timer',
      'night countdown',
      'relaxing sleep audio',
    ],
  }),
  pomodoro: Object.freeze({
    titleTag: 'Pomodoro Study Session',
    audioIntent: 'for studying',
    category: 'Education',
    hashtags: ['#Pomodoro', '#StudyWithMe'],
    tags: [
      'pomodoro timer',
      'pomodoro study session',
      'study with me timer',
      'productivity timer',
      'focus sprint',
    ],
  }),
});

const sanitizeHashtag = (raw) => {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .trim();
  return cleaned ? `#${cleaned}` : null;
};

const dedupeCaseInsensitive = (items) => {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (typeof item !== 'string') {
      continue;
    }
    const trimmed = item.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
  }
  return result;
};

const clampText = (text, maxLength) => {
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
};

export const resolveYoutubeContext = ({
  totalSeconds,
  audioProfileId = DEFAULT_CONFIG.timer.audioProfile,
  breathPatternId = DEFAULT_CONFIG.timer.breathPattern,
  useCaseId = DEFAULT_CONFIG.timer.useCase,
  includeEndChime = DEFAULT_CONFIG.timer.includeEndChime,
  showBreathCue = DEFAULT_CONFIG.timer.showBreathCue,
  customTitle = '',
} = {}) => {
  if (!Number.isInteger(totalSeconds) || totalSeconds <= 0) {
    throw new Error('totalSeconds must be a positive integer.');
  }

  const audioProfile = AUDIO_PROFILES[audioProfileId];
  if (!audioProfile) {
    throw new Error(`Unknown audioProfileId: "${audioProfileId}".`);
  }

  const breathPattern = BREATH_PATTERNS[breathPatternId];
  if (!breathPattern) {
    throw new Error(`Unknown breathPatternId: "${breathPatternId}".`);
  }

  const useCase = USE_CASE_PRESETS[useCaseId];
  if (!useCase) {
    throw new Error(`Unknown useCaseId: "${useCaseId}".`);
  }

  return {
    totalSeconds,
    humanDuration: formatHumanDuration(totalSeconds),
    audioProfile,
    breathPattern,
    breathCycleSeconds: getBreathCycleSeconds(breathPattern),
    useCase,
    useCaseSeo: USE_CASE_KEYWORDS[useCaseId],
    includeEndChime: Boolean(includeEndChime),
    showBreathCue: Boolean(showBreathCue),
    customTitle: typeof customTitle === 'string' ? customTitle.trim() : '',
  };
};

const buildTitleFromContext = (ctx) => {
  if (ctx.customTitle) {
    return clampText(ctx.customTitle, MAX_TITLE_CHARS);
  }

  const audioSegment =
    ctx.audioProfile.id === 'silent'
      ? 'Silent Countdown Timer'
      : `Countdown Timer with ${ctx.audioProfile.shortLabel}`;

  const candidates = [
    `${ctx.humanDuration} ${audioSegment} • ${ctx.useCaseSeo.titleTag} | ${CHANNEL_CONFIG.name}`,
    `${ctx.humanDuration} ${audioSegment} • ${ctx.useCaseSeo.titleTag}`,
    `${ctx.humanDuration} ${audioSegment} | ${CHANNEL_CONFIG.name}`,
    `${ctx.humanDuration} ${audioSegment}`,
  ];

  const fitting = candidates.find((candidate) => candidate.length <= MAX_TITLE_CHARS);
  return fitting ?? clampText(candidates[candidates.length - 1], MAX_TITLE_CHARS);
};

const buildHashtagsFromContext = (ctx) => {
  const audioHash = sanitizeHashtag(ctx.audioProfile.shortLabel);
  const rawTags = [
    sanitizeHashtag(CHANNEL_CONFIG.name),
    '#CountdownTimer',
    audioHash,
    ...ctx.useCaseSeo.hashtags,
  ].filter(Boolean);

  return dedupeCaseInsensitive(rawTags).slice(0, MAX_HASHTAGS);
};

const buildTagsFromContext = (ctx) => {
  const durationLower = ctx.humanDuration.toLowerCase();
  const singularDuration = durationLower
    .replace(/\bhours\b/g, 'hour')
    .replace(/\bminutes\b/g, 'minute')
    .replace(/\bseconds\b/g, 'second');

  const audioIntentTag =
    ctx.audioProfile.id === 'silent'
      ? `silent timer ${ctx.useCaseSeo.audioIntent}`
      : `${ctx.audioProfile.seoTag} ${ctx.useCaseSeo.audioIntent}`;

  const rawCandidates = [
    `${singularDuration} timer`,
    `${durationLower} countdown`,
    `${singularDuration} countdown timer`,
    ctx.audioProfile.seoTag,
    `${singularDuration} timer ${ctx.audioProfile.seoTag}`,
    audioIntentTag,
    ctx.breathPattern.label.toLowerCase(),
    'calm countdown timer',
    'visual breathing timer',
    ...ctx.useCaseSeo.tags,
    ctx.includeEndChime ? 'timer with gentle chime' : 'silent end timer',
    CHANNEL_CONFIG.name.toLowerCase(),
  ];

  const uniqueTags = dedupeCaseInsensitive(rawCandidates.map((tag) => tag.toLowerCase()));
  const bounded = [];
  let charCount = 0;

  for (const tag of uniqueTags) {
    const separatorLength = bounded.length === 0 ? 0 : 2;
    if (charCount + separatorLength + tag.length > MAX_TAGS_CHARS) {
      continue;
    }
    bounded.push(tag);
    charCount += separatorLength + tag.length;
  }

  return bounded;
};

const buildDescriptionFromContext = (ctx, chapters, hashtags) => {
  const openingLine =
    ctx.audioProfile.id === 'silent'
      ? `${ctx.humanDuration} silent visual countdown timer. ${ctx.useCase.hook}.`
      : `${ctx.humanDuration} calm countdown timer paired with ${ctx.audioProfile.label.toLowerCase()}. ${ctx.useCase.hook}.`;

  const chimeLine = ctx.includeEndChime
    ? 'Gentle completion chime at 00:00'
    : 'Silent finish (no alarm at 00:00)';

  const breathLine = ctx.showBreathCue
    ? `${ctx.breathPattern.label} — ${ctx.breathPattern.description} (${ctx.breathCycleSeconds}s cycle)`
    : `${ctx.breathPattern.label} — subtle gradient pulse (${ctx.breathCycleSeconds}s cycle)`;

  const sections = [
    openingLine,
    `Designed by ${CHANNEL_CONFIG.name} for zero-clutter sessions—let the breath-synced gradient pace your nervous system while you stay locked in.`,
    '',
    'Session Details:',
    `• Duration: ${ctx.humanDuration}`,
    `• Audio: ${ctx.audioProfile.label} (${ctx.audioProfile.description})`,
    `• Breathing Pace: ${breathLine}`,
    `• Finish: ${chimeLine}`,
  ];

  if (chapters.length >= MIN_YOUTUBE_CHAPTERS) {
    sections.push('', 'Chapters:');
    for (const chapter of chapters) {
      sections.push(`${chapter.timestamp} ${chapter.label}`);
    }
  }

  sections.push(
    '',
    'How to Use This Timer:',
    '1. Set your volume to a soft, comfortable background level.',
    '2. Follow the gentle background pulse if you want a steady breathing cue.',
    '3. Full-screen the timer on a side monitor or tablet to eliminate visual clutter.',
    '',
    `Subscribe to ${CHANNEL_CONFIG.name}: ${CHANNEL_CONFIG.youtubeUrl}`,
    `Open-Source Engine (Timekeeper): ${CHANNEL_CONFIG.repoUrl}`,
    `Support the Project: ${CHANNEL_CONFIG.sponsorsUrl}`,
    '',
    hashtags.join(' '),
  );

  return clampText(sections.join('\n'), MAX_DESCRIPTION_CHARS);
};

export const buildYoutubeTitle = (options) => buildTitleFromContext(resolveYoutubeContext(options));

export const buildYoutubeHashtags = (options) =>
  buildHashtagsFromContext(resolveYoutubeContext(options));

export const buildYoutubeTags = (options) => buildTagsFromContext(resolveYoutubeContext(options));

export const buildYoutubeMetadataBundle = (options) => {
  const ctx = resolveYoutubeContext(options);
  const chapters = buildChapters(ctx.totalSeconds, { includeEndChime: ctx.includeEndChime });
  const title = buildTitleFromContext(ctx);
  const hashtags = buildHashtagsFromContext(ctx);
  const tags = buildTagsFromContext(ctx);
  const description = buildDescriptionFromContext(ctx, chapters, hashtags);

  return {
    title,
    description,
    tags,
    tagsCsv: tags.join(', '),
    hashtags,
    chapters,
    pinnedComment: ctx.useCase.pinnedPrompt,
    category: ctx.useCaseSeo.category,
  };
};
