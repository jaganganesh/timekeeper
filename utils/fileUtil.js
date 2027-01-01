import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const WINDOWS_RESERVED_NAME_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export const sanitizeSlug = (input, fallback = 'timer') => {
  if (typeof input !== 'string') {
    return fallback;
  }

  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');

  if (!cleaned || WINDOWS_RESERVED_NAME_RE.test(cleaned)) {
    return fallback;
  }

  return cleaned;
};

export const buildOutputFilePaths = ({
  outputDir,
  durationCompact,
  audioProfileId,
  breathPatternId,
  useCaseId,
  customSlug,
}) => {
  if (typeof outputDir !== 'string' || !outputDir.trim()) {
    throw new Error('outputDir must be a non-empty string.');
  }

  const rawName =
    customSlug && customSlug.trim()
      ? customSlug
      : [durationCompact, audioProfileId, breathPatternId, useCaseId].filter(Boolean).join('-');

  const slug = sanitizeSlug(rawName, 'breathe-and-count-timer');
  const resolvedDir = path.resolve(outputDir);

  return {
    slug,
    outputDir: resolvedDir,
    videoPath: path.join(resolvedDir, `${slug}.mp4`),
    metadataPath: path.join(resolvedDir, `${slug}.metadata.txt`),
  };
};

export const ensureDirectory = async (dirPath) => {
  if (typeof dirPath !== 'string' || !dirPath.trim()) {
    throw new Error('dirPath must be a non-empty string.');
  }
  const resolved = path.resolve(dirPath);
  await fs.mkdir(resolved, { recursive: true });
  return resolved;
};

export const fileExists = async (filePath) => {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    return false;
  }
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
};

export const writeTextFileAtomic = async (filePath, content) => {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    throw new Error('filePath must be a non-empty string.');
  }
  if (typeof content !== 'string') {
    throw new Error('content must be a string.');
  }

  const resolved = path.resolve(filePath);
  await ensureDirectory(path.dirname(resolved));

  const tempPath = `${resolved}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(tempPath, content, 'utf8');
    await fs.rename(tempPath, resolved);
    return resolved;
  } catch (error) {
    await fs.unlink(tempPath).catch(() => {});
    throw error;
  }
};

export const escapeFfmpegFilterPath = (filePath) => {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    throw new Error('filePath must be a non-empty string.');
  }

  return path.resolve(filePath).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
};
