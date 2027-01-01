#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  AUDIO_PROFILES,
  BREATH_PATTERNS,
  CHANNEL_CONFIG,
  DEFAULT_CONFIG,
  USE_CASE_PRESETS,
} from './configuration.js';
import { createTimerPackage } from './modules/timerModule.js';
import { GRADIENT_STYLES } from './services/videoService.js';
import { getBreathCycleSeconds, parseDurationToSeconds } from './utils/timeUtil.js';

const INT_RE = /^-?\d+$/;
const DURATION_SHORTHAND_RE = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i;

const CLI_OPTIONS = {
  duration: { type: 'string', short: 'd' },
  hours: { type: 'string', short: 'H' },
  minutes: { type: 'string', short: 'm' },
  seconds: { type: 'string', short: 's' },
  audio: { type: 'string', short: 'a' },
  breath: { type: 'string', short: 'b' },
  gradient: { type: 'string', short: 'g' },
  'use-case': { type: 'string', short: 'u' },
  'color-start': { type: 'string' },
  'color-end': { type: 'string' },
  'text-color': { type: 'string' },
  'font-family': { type: 'string' },
  'font-weight': { type: 'string' },
  'font-size': { type: 'string' },
  'font-path': { type: 'string' },
  'custom-audio': { type: 'string' },
  volume: { type: 'string' },
  width: { type: 'string' },
  height: { type: 'string' },
  fps: { type: 'string' },
  crf: { type: 'string' },
  preset: { type: 'string' },
  'ffmpeg-path': { type: 'string' },
  title: { type: 'string' },
  slug: { type: 'string' },
  'output-dir': { type: 'string', short: 'o' },
  'fonts-dir': { type: 'string' },
  'no-chime': { type: 'boolean' },
  'no-breath-cue': { type: 'boolean' },
  'skip-video': { type: 'boolean' },
  'metadata-only': { type: 'boolean' },
  'skip-metadata': { type: 'boolean' },
  'dry-run': { type: 'boolean' },
  json: { type: 'boolean' },
  'list-presets': { type: 'boolean', short: 'l' },
  help: { type: 'boolean', short: 'h' },
};

const parseStrictInt = (raw, flagName) => {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!INT_RE.test(trimmed)) {
    throw new Error(`Flag --${flagName} must be an integer (received "${raw}").`);
  }
  const value = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(value)) {
    throw new Error(`Flag --${flagName} is out of safe integer range.`);
  }
  return value;
};

const parseStrictFloat = (raw, flagName) => {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) {
    throw new Error(`Flag --${flagName} must be a number.`);
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    throw new Error(`Flag --${flagName} must be a finite number (received "${raw}").`);
  }
  return value;
};

export const parseDurationFlag = (raw) => {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('Flag --duration must be a non-empty value (e.g. 25m, 1h30m, 90s, or 1500).');
  }

  const compact = raw.trim().replace(/\s+/g, '');
  if (/^\d+$/.test(compact)) {
    return parseDurationToSeconds(0, 0, Number.parseInt(compact, 10));
  }

  const match = compact.match(DURATION_SHORTHAND_RE);
  if (!match || (!match[1] && !match[2] && !match[3])) {
    throw new Error(
      `Invalid --duration value "${raw}". Use seconds (1500) or shorthand (25m, 1h30m, 45s).`,
    );
  }

  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const minutes = match[2] ? Number.parseInt(match[2], 10) : 0;
  const seconds = match[3] ? Number.parseInt(match[3], 10) : 0;

  return parseDurationToSeconds(hours, minutes, seconds);
};

export const formatHelpText = () =>
  [
    `Timekeeper — Automated Breathwork & Focus Timer Generator (${CHANNEL_CONFIG.name})`,
    '',
    'Usage:',
    '  node index.js --duration 25m [options]',
    '  node index.js --hours 1 --minutes 30 --audio brown --breath coherent --gradient radial',
    '',
    'Duration (provide --duration OR --hours/--minutes/--seconds):',
    '  -d, --duration <val>     Total seconds or shorthand (e.g. 25m, 1h30m, 45s, 1500)',
    '  -H, --hours <int>        Hours component (0-24)',
    '  -m, --minutes <int>      Minutes component',
    '  -s, --seconds <int>      Seconds component',
    '',
    'Presets & Styling:',
    `  -a, --audio <id>         Audio profile (default: ${DEFAULT_CONFIG.timer.audioProfile})`,
    `  -b, --breath <id>        Breath pattern (default: ${DEFAULT_CONFIG.timer.breathPattern})`,
    `  -g, --gradient <style>   Gradient style: ${Object.keys(GRADIENT_STYLES).join(', ')} (default: vertical)`,
    `  -u, --use-case <id>      YouTube SEO preset (default: ${DEFAULT_CONFIG.timer.useCase})`,
    `      --color-start <hex>  Gradient start color (default: ${DEFAULT_CONFIG.timer.colorStart})`,
    `      --color-end <hex>    Gradient end color (default: ${DEFAULT_CONFIG.timer.colorEnd})`,
    '      --text-color <hex>   Override auto-contrasting text color',
    `      --font-family <name> Google Font family (default: ${DEFAULT_CONFIG.timer.fontFamily})`,
    `      --font-weight <int>  Font weight 100-900 (default: ${DEFAULT_CONFIG.timer.fontWeight})`,
    `      --font-size <int>    Countdown font size (default: ${DEFAULT_CONFIG.timer.fontSize})`,
    '      --font-path <path>   Use a local .ttf/.otf font instead of Google Fonts',
    '      --custom-audio <p>   Loop a local audio file instead of synthesized noise',
    '      --volume <num>       Audio gain multiplier (0 < volume <= 2, default: 1)',
    '',
    'Video & Output:',
    `  -o, --output-dir <dir>   Output directory (default: ${DEFAULT_CONFIG.paths.outputDir})`,
    '      --fonts-dir <dir>    Font cache directory',
    '      --slug <name>        Custom output filename slug',
    '      --title <text>       Custom YouTube title override',
    `      --width <int>        Video width (default: ${DEFAULT_CONFIG.video.width})`,
    `      --height <int>       Video height (default: ${DEFAULT_CONFIG.video.height})`,
    `      --fps <int>          Frame rate (default: ${DEFAULT_CONFIG.video.fps})`,
    `      --crf <int>          H.264 CRF quality 0-51 (default: ${DEFAULT_CONFIG.video.crf})`,
    `      --preset <name>      FFmpeg x264 preset (default: ${DEFAULT_CONFIG.video.preset})`,
    '      --ffmpeg-path <path> Custom path to ffmpeg executable',
    '',
    'Modes & Flags:',
    '      --no-chime           Disable the gentle completion chime at 00:00',
    '      --no-breath-cue      Hide Inhale/Hold/Exhale text cues',
    '      --metadata-only      Generate .metadata.txt only (alias: --skip-video)',
    '      --skip-metadata      Render .mp4 only without .metadata.txt',
    '      --dry-run            Validate inputs and print planned output paths',
    '      --json               Emit machine-readable JSON result to stdout',
    '  -l, --list-presets       List all audio, breath, gradient, and use-case presets',
    '  -h, --help               Show this help message',
  ].join('\n');

export const formatPresetsText = () => {
  const lines = ['Audio Profiles (--audio):'];
  for (const profile of Object.values(AUDIO_PROFILES)) {
    lines.push(`  ${profile.id.padEnd(10)} ${profile.label} — ${profile.description}`);
  }

  lines.push('', 'Breath Patterns (--breath):');
  for (const pattern of Object.values(BREATH_PATTERNS)) {
    const cycle = getBreathCycleSeconds(pattern);
    lines.push(`  ${pattern.id.padEnd(10)} ${pattern.label} (${cycle}s) — ${pattern.description}`);
  }

  lines.push('', 'Gradient Styles (--gradient):');
  for (const style of Object.keys(GRADIENT_STYLES)) {
    lines.push(`  ${style}`);
  }

  lines.push('', 'Use-Case Presets (--use-case):');
  for (const preset of Object.values(USE_CASE_PRESETS)) {
    lines.push(`  ${preset.id.padEnd(12)} ${preset.label} — ${preset.hook}`);
  }

  return lines.join('\n');
};

export const formatProgressBar = (percent, stage = 'compose') => {
  const safePercent = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  const barWidth = 24;
  const filled = Math.round((safePercent / 100) * barWidth);
  const bar = `${'#'.repeat(filled)}${'-'.repeat(barWidth - filled)}`;
  const stageLabel = stage === 'background' ? 'Gradient' : 'Encoding';
  return `[${bar}] ${safePercent.toFixed(1).padStart(5, ' ')}%  ${stageLabel}`;
};

export const parseCliArgs = (argv = []) => {
  const { values, positionals } = parseArgs({
    args: argv,
    options: CLI_OPTIONS,
    strict: true,
    allowPositionals: true,
  });

  if (positionals.length > 0) {
    throw new Error(`Unexpected positional argument(s): ${positionals.join(', ')}`);
  }

  const mode = values.help ? 'help' : values['list-presets'] ? 'list-presets' : 'generate';
  const jsonOutput = Boolean(values.json);

  if (mode !== 'generate') {
    return { mode, jsonOutput, request: null };
  }

  const hasDuration = values.duration !== undefined;
  const hasParts =
    values.hours !== undefined || values.minutes !== undefined || values.seconds !== undefined;

  if (hasDuration && hasParts) {
    throw new Error('Use either --duration OR --hours/--minutes/--seconds, not both.');
  }

  const request = {
    audioProfileId: values.audio,
    breathPatternId: values.breath,
    gradientStyle: values.gradient !== undefined ? values.gradient.trim().toLowerCase() : undefined,
    useCaseId: values['use-case'],
    colorStart: values['color-start'],
    colorEnd: values['color-end'],
    textColor: values['text-color'],
    fontFamily: values['font-family'],
    fontPath: values['font-path'],
    customAudioPath: values['custom-audio'],
    preset: values.preset,
    ffmpegPath: values['ffmpeg-path'],
    customTitle: values.title,
    customSlug: values.slug,
    outputDir: values['output-dir'],
    fontsDir: values['fonts-dir'],
    includeEndChime: values['no-chime'] ? false : undefined,
    showBreathCue: values['no-breath-cue'] ? false : undefined,
    skipVideo: Boolean(values['skip-video'] || values['metadata-only']),
    skipMetadata: Boolean(values['skip-metadata']),
    dryRun: Boolean(values['dry-run']),
  };

  if (hasDuration) {
    request.totalSeconds = parseDurationFlag(values.duration);
  } else if (hasParts) {
    if (values.hours !== undefined) {
      request.hours = parseStrictInt(values.hours, 'hours');
    }
    if (values.minutes !== undefined) {
      request.minutes = parseStrictInt(values.minutes, 'minutes');
    }
    if (values.seconds !== undefined) {
      request.seconds = parseStrictInt(values.seconds, 'seconds');
    }
  }

  if (values['font-weight'] !== undefined) {
    request.fontWeight = parseStrictInt(values['font-weight'], 'font-weight');
  }
  if (values['font-size'] !== undefined) {
    request.fontSize = parseStrictInt(values['font-size'], 'font-size');
  }
  if (values.width !== undefined) {
    request.width = parseStrictInt(values.width, 'width');
  }
  if (values.height !== undefined) {
    request.height = parseStrictInt(values.height, 'height');
  }
  if (values.fps !== undefined) {
    request.fps = parseStrictInt(values.fps, 'fps');
  }
  if (values.crf !== undefined) {
    request.crf = parseStrictInt(values.crf, 'crf');
  }
  if (values.volume !== undefined) {
    request.volume = parseStrictFloat(values.volume, 'volume');
  }

  return { mode, jsonOutput, request };
};

export const runCli = async (
  argv = process.argv.slice(2),
  {
    stdout = process.stdout,
    stderr = process.stderr,
    createTimerPackageImpl = createTimerPackage,
    attachSignals = true,
  } = {},
) => {
  const abortController = new AbortController();
  const handleSignal = () => {
    if (!abortController.signal.aborted) {
      abortController.abort();
    }
  };

  if (attachSignals) {
    process.on('SIGINT', handleSignal);
    process.on('SIGTERM', handleSignal);
  }

  let wroteProgress = false;

  try {
    const parsed = parseCliArgs(argv);

    if (parsed.mode === 'help') {
      stdout.write(`${formatHelpText()}\n`);
      return 0;
    }

    if (parsed.mode === 'list-presets') {
      stdout.write(`${formatPresetsText()}\n`);
      return 0;
    }

    const showLiveProgress = Boolean(stdout.isTTY) && !parsed.jsonOutput;

    const result = await createTimerPackageImpl(parsed.request, {
      signal: abortController.signal,
      onProgress: showLiveProgress
        ? (event) => {
            if (event.overallPercent !== null) {
              stdout.write(`\r${formatProgressBar(event.overallPercent, event.stage)}`);
              wroteProgress = true;
            }
          }
        : undefined,
    });

    if (wroteProgress) {
      stdout.write(`\r${formatProgressBar(100, 'compose')}\n`);
    }

    if (parsed.jsonOutput) {
      stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      return 0;
    }

    const lines = [
      result.dryRun
        ? `Dry run complete (${result.durationHuman})`
        : `Timer package created (${result.durationHuman})`,
      `  Slug:     ${result.slug}`,
    ];
    if (result.gradientStyle) {
      lines.push(`  Gradient: ${result.gradientStyle}`);
    }
    if (result.videoPath) {
      lines.push(`  Video:    ${result.videoPath}`);
    }
    if (result.metadataPath) {
      lines.push(`  Metadata: ${result.metadataPath}`);
    }
    if (!result.dryRun) {
      lines.push(`  Elapsed:  ${(result.elapsedMs / 1000).toFixed(2)}s`);
    }

    stdout.write(`${lines.join('\n')}\n`);
    return 0;
  } catch (error) {
    if (wroteProgress) {
      stdout.write('\n');
    }
    const message = error instanceof Error ? error.message : String(error);
    stderr.write(`Error: ${message}\n`);
    return abortController.signal.aborted ? 130 : 1;
  } finally {
    if (attachSignals) {
      process.off('SIGINT', handleSignal);
      process.off('SIGTERM', handleSignal);
    }
  }
};

export const isDirectExecution = (
  argv1 = process.argv[1],
  moduleUrl = import.meta.url,
  platform = process.platform,
) => {
  if (!argv1) {
    return false;
  }
  const entryPath = path.resolve(argv1);
  const currentPath = path.resolve(fileURLToPath(moduleUrl));
  if (platform === 'win32') {
    return entryPath.toLowerCase() === currentPath.toLowerCase();
  }
  return entryPath === currentPath;
};

if (isDirectExecution()) {
  const exitCode = await runCli(process.argv.slice(2));
  process.exitCode = exitCode;
}
