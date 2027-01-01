const MAX_DURATION_SECONDS = 24 * 3600;
const MIN_CHAPTER_GAP_SECONDS = 10;

const assertNonNegativeInteger = (value, label) => {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }
};

const assertFiniteNonNegative = (value, label) => {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a non-negative finite number.`);
  }
};

const pluralize = (count, singular) => `${count} ${singular}${count === 1 ? '' : 's'}`;

export const parseDurationToSeconds = (hours = 0, minutes = 0, seconds = 0) => {
  assertNonNegativeInteger(hours, 'Hours');
  assertNonNegativeInteger(minutes, 'Minutes');
  assertNonNegativeInteger(seconds, 'Seconds');

  const total = hours * 3600 + minutes * 60 + seconds;
  if (total <= 0) {
    throw new Error('Total duration must be greater than 0 seconds.');
  }
  if (total > MAX_DURATION_SECONDS) {
    throw new Error(`Total duration cannot exceed ${MAX_DURATION_SECONDS / 3600} hours.`);
  }
  return total;
};

export const formatClock = (totalSeconds, forceHours = false) => {
  assertFiniteNonNegative(totalSeconds, 'Seconds');

  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;

  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0 || forceHours) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
};

export const formatChapterTimestamp = (totalSeconds) => {
  assertFiniteNonNegative(totalSeconds, 'Seconds');

  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;

  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${minutes}:${pad(seconds)}`;
};

export const formatHumanDuration = (totalSeconds) => {
  assertNonNegativeInteger(totalSeconds, 'Total seconds');
  if (totalSeconds === 0) {
    return '0 Seconds';
  }

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts = [];
  if (hours > 0) {
    parts.push(pluralize(hours, 'Hour'));
  }
  if (minutes > 0) {
    parts.push(pluralize(minutes, 'Minute'));
  }
  if (seconds > 0) {
    parts.push(pluralize(seconds, 'Second'));
  }

  return parts.join(' ');
};

export const formatCompactDuration = (totalSeconds) => {
  assertNonNegativeInteger(totalSeconds, 'Total seconds');
  if (totalSeconds === 0) {
    return '0s';
  }

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts = [];
  if (hours > 0) {
    parts.push(`${hours}h`);
  }
  if (minutes > 0) {
    parts.push(`${minutes}m`);
  }
  if (seconds > 0) {
    parts.push(`${seconds}s`);
  }

  return parts.join('-');
};

export const buildChapters = (totalSeconds, { includeEndChime = true } = {}) => {
  assertNonNegativeInteger(totalSeconds, 'Total seconds');
  if (totalSeconds <= 0) {
    throw new Error('Total duration must be greater than 0 seconds.');
  }

  const candidates = [
    { seconds: 0, label: `Start — ${formatHumanDuration(totalSeconds)} Countdown` },
  ];

  if (totalSeconds >= 1200) {
    candidates.push({ seconds: Math.floor(totalSeconds / 4), label: 'Quarter Mark' });
  }
  if (totalSeconds >= 240) {
    candidates.push({ seconds: Math.floor(totalSeconds / 2), label: 'Halfway Mark' });
  }
  if (totalSeconds >= 900) {
    candidates.push({ seconds: totalSeconds - 300, label: 'Final 5 Minutes' });
  }
  if (includeEndChime && totalSeconds >= 60) {
    candidates.push({ seconds: totalSeconds - 5, label: 'Gentle Completion Chime' });
  }

  const chapters = [];
  for (const item of candidates) {
    const prev = chapters[chapters.length - 1];
    if (prev && item.seconds - prev.seconds < MIN_CHAPTER_GAP_SECONDS) {
      continue;
    }
    chapters.push({
      seconds: item.seconds,
      timestamp: formatChapterTimestamp(item.seconds),
      label: item.label,
    });
  }

  return chapters;
};

export const getBreathCycleSeconds = (pattern) => {
  if (!pattern || typeof pattern !== 'object') {
    throw new Error('Breath pattern must be an object.');
  }

  const { inhaleSeconds, holdInSeconds = 0, exhaleSeconds, holdOutSeconds = 0 } = pattern;

  assertFiniteNonNegative(inhaleSeconds, 'inhaleSeconds');
  assertFiniteNonNegative(holdInSeconds, 'holdInSeconds');
  assertFiniteNonNegative(exhaleSeconds, 'exhaleSeconds');
  assertFiniteNonNegative(holdOutSeconds, 'holdOutSeconds');

  if (inhaleSeconds <= 0 || exhaleSeconds <= 0) {
    throw new Error('inhaleSeconds and exhaleSeconds must be greater than 0.');
  }

  return Number((inhaleSeconds + holdInSeconds + exhaleSeconds + holdOutSeconds).toFixed(3));
};
