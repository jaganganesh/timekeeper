# Changelog

All notable changes to **Timekeeper** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2027-01-01

### Added

- **Core Utilities (`utils/`):**
  - `colorUtil.js`: Hex/RGB parsing and automatic WCAG contrast text color selection.
  - `timeUtil.js`: Duration parsing, clock formatting (`MM:SS` / `HH:MM:SS`), breath-cycle duration calculation, and YouTube chapter math.
  - `fileUtil.js`: Windows-safe slug generation (guarding reserved filenames like `CON`/`NUL`/`LPT1`), atomic file writes, and FFmpeg filter path escaping.
- **Libraries (`libraries/`):**
  - `ffmpegLibrary.js`: Bounded-buffer FFmpeg subprocess runner (`shell: false`, `windowsHide: true`), progress parser, and `drawtext` escaping.
  - `fontLibrary.js`: Google Fonts `.ttf` downloader with local caching and magic-byte verification.
  - `youtubeLibrary.js`: YouTube SEO title (`<= 100` chars), description (`<= 5,000` chars), chapter block, deduplicated tags (`<= 500` chars), hashtags (`<= 5`), and pinned comment builders.
- **Services (`services/`):**
  - `audioService.js`: Synthesized `brown`, `white`, `pink`, `black`, `ambient`, and `silent` profiles, custom looped audio support, fade-in/out envelopes, and a 528 Hz harmonic completion chime.
  - `videoService.js`: 2-pass breath-synced gradient pipeline supporting `vertical`, `horizontal`, `diagonal`, and `radial` styles, fixed-slot jitter-free countdown digits, `Inhale`/`Hold`/`Exhale` cues, and a 1-second end hold on `00:00`.
  - `metadataService.js`: Copy-paste-ready `.metadata.txt` YouTube upload sheet formatter and atomic writer.
- **Orchestration & CLI (`modules/timerModule.js`, `index.js`):**
  - Zero-dependency `node:util` `parseArgs` CLI with `-g/--gradient`, `--dry-run`, `--metadata-only`, `--json`, `--list-presets`, live ASCII progress bar, Windows case-insensitive entry detection, and graceful `SIGINT`/`SIGTERM` cancellation.
- **Quality Gates & Documentation (`tests/`, root docs):**
  - 1:1 Vitest regression suites paired with Prettier, Oxlint, and Husky pre-commit hooks.
  - `README.md`, `CONTRIBUTING.md`, `PRIVACY.md`, `TERMS.md`, and `.github/FUNDING.yml` under `GPL-3.0-or-later`.
