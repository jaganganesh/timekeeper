import { spawn } from 'node:child_process';

const DEFAULT_FFMPEG_BIN = 'ffmpeg';
const MAX_CAPTURE_CHARS = 16384;
const MAX_LINE_BUFFER_CHARS = 4096;
const PROGRESS_TIME_RE = /time=(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/;

const appendBounded = (current, chunk) => {
  const combined = current + chunk;
  if (combined.length <= MAX_CAPTURE_CHARS) {
    return combined;
  }
  return combined.slice(combined.length - MAX_CAPTURE_CHARS);
};

export const resolveFfmpegBinary = (customPath) => {
  if (typeof customPath === 'string' && customPath.trim()) {
    return customPath.trim();
  }
  if (typeof process.env.FFMPEG_PATH === 'string' && process.env.FFMPEG_PATH.trim()) {
    return process.env.FFMPEG_PATH.trim();
  }
  return DEFAULT_FFMPEG_BIN;
};

export const parseFfmpegTimeToSeconds = (line) => {
  if (typeof line !== 'string') {
    return null;
  }

  const match = line.match(PROGRESS_TIME_RE);
  if (!match) {
    return null;
  }

  const hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);
  const seconds = Number.parseFloat(match[3]);

  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) {
    return null;
  }

  return Number((hours * 3600 + minutes * 60 + seconds).toFixed(3));
};

export const escapeDrawtextText = (text) => {
  if (typeof text !== 'string') {
    throw new Error('Drawtext value must be a string.');
  }

  return text
    .replace(/\r?\n/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/:/g, '\\:')
    .replace(/%/g, '\\%');
};

export const runFfmpeg = (
  args,
  { ffmpegPath, cwd, onProgress, totalDurationSeconds = 0, spawnImpl = spawn, signal } = {},
) => {
  if (!Array.isArray(args) || args.length === 0 || args.some((arg) => typeof arg !== 'string')) {
    return Promise.reject(new Error('FFmpeg args must be a non-empty array of strings.'));
  }

  if (typeof spawnImpl !== 'function') {
    return Promise.reject(new Error('spawnImpl must be a function.'));
  }

  if (signal?.aborted) {
    return Promise.reject(new Error('FFmpeg execution aborted before start.'));
  }

  const binary = resolveFfmpegBinary(ffmpegPath);

  return new Promise((resolve, reject) => {
    let settled = false;
    let stdout = '';
    let stderr = '';
    let lineBuffer = '';

    const child = spawnImpl(binary, args, {
      cwd,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const cleanup = () => {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
    };

    const fail = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error);
    };

    const succeed = (result) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(result);
    };

    const onAbort = () => {
      if (typeof child.kill === 'function') {
        child.kill('SIGTERM');
      }
      fail(new Error('FFmpeg execution was aborted.'));
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const emitProgressLine = (rawLine) => {
      if (typeof onProgress !== 'function') {
        return;
      }
      const currentSeconds = parseFfmpegTimeToSeconds(rawLine);
      if (currentSeconds === null) {
        return;
      }
      const percent =
        Number.isFinite(totalDurationSeconds) && totalDurationSeconds > 0
          ? Number(
              Math.min(100, Math.max(0, (currentSeconds / totalDurationSeconds) * 100)).toFixed(1),
            )
          : null;

      onProgress({
        currentSeconds,
        totalSeconds: totalDurationSeconds > 0 ? totalDurationSeconds : null,
        percent,
        rawLine,
      });
    };

    if (child.stdout) {
      child.stdout.on('data', (chunk) => {
        stdout = appendBounded(stdout, chunk.toString('utf8'));
      });
    }

    if (child.stderr) {
      child.stderr.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        stderr = appendBounded(stderr, text);

        if (typeof onProgress === 'function') {
          lineBuffer += text;
          const lines = lineBuffer.split(/\r\n|\r|\n/);
          lineBuffer = lines.pop() ?? '';
          if (lineBuffer.length > MAX_LINE_BUFFER_CHARS) {
            lineBuffer = lineBuffer.slice(lineBuffer.length - MAX_LINE_BUFFER_CHARS);
          }
          for (const line of lines) {
            if (line.trim()) {
              emitProgressLine(line);
            }
          }
        }
      });
    }

    child.on('error', (error) => {
      if (error?.code === 'ENOENT') {
        fail(
          new Error(
            `FFmpeg binary "${binary}" was not found. Install FFmpeg (e.g., winget install Gyan.FFmpeg) or set FFMPEG_PATH.`,
          ),
        );
        return;
      }
      fail(error);
    });

    child.on('close', (code) => {
      if (lineBuffer.trim()) {
        emitProgressLine(lineBuffer);
        lineBuffer = '';
      }

      if (code === 0) {
        succeed({ code: 0, stdout, stderr, binary });
        return;
      }

      const tail = stderr.trim().slice(-600);
      fail(new Error(`FFmpeg exited with code ${code}${tail ? `: ${tail}` : ''}`));
    });
  });
};

export const checkFfmpegAvailable = async ({ ffmpegPath, spawnImpl = spawn } = {}) => {
  const result = await runFfmpeg(['-version'], { ffmpegPath, spawnImpl });
  const firstLine = result.stdout.split(/\r?\n/)[0]?.trim() || 'unknown';
  return {
    available: true,
    binary: result.binary,
    version: firstLine,
  };
};
