# Timekeeper

CLI-based automated video generator for breathwork and focus countdown timers, built for **[BreatheAndCount](https://www.youtube.com/@BreatheAndCount)**.

Timekeeper renders 1080p YouTube-ready `.mp4` countdown videos with cosine-eased breath-synced gradients, jitter-free fixed-slot typography, synthesized ambient/noise audio, optional completion chimes, cached Google Fonts, and paired `.metadata.txt` YouTube SEO upload sheets.

---

## Features

- **2-Pass FFmpeg Pipeline:** Pre-renders a single breath cycle on a low-resolution gradient canvas (`64×36`), scales smoothly to 1080p, and loops it seamlessly with `+faststart` MP4 muxing.
- **4 Breath-Synced Gradient Styles:** Choose `vertical`, `horizontal`, `diagonal`, or `radial` gradients with a 65% spatial / 35% cosine breath-pulse blend.
- **Jitter-Free Countdown & Clean `00:00` Finish:** Renders each digit and `:` separator in fixed horizontal slots so colons never shift when proportional digits change, holds cleanly on `00:00` for 1 second, and clears breath cues (`Inhale` / `Hold` / `Exhale`) at `00:00`.
- **Synthesized Audio & Custom Loops:** Built-in FFmpeg filter graphs for `brown`, `white`, `pink`, `black`, `ambient`, and `silent` profiles, plus `--custom-audio` looping and a 528 Hz harmonic completion chime.
- **WCAG Auto-Contrast & Google Font Cache:** Automatically picks optimal light or dark countdown text colors from gradient luminance and caches TrueType Google Fonts locally (default: `Plus Jakarta Sans`, weight `600`) with magic-byte verification.
- **YouTube SEO Metadata Sheet:** Generates copy-paste-ready `.metadata.txt` files with titles (`<= 100` chars), descriptions (`<= 5,000` chars), automatic chapter blocks (`3+` chapters), deduplicated tags (`<= 500` chars), hashtags (`<= 5`), pinned comments, and a render summary.
- **Windows-Safe & Atomic:** Guards reserved Windows filenames (`CON`, `NUL`, `LPT1`), escapes Windows drive colons for FFmpeg `drawtext`, writes files atomically, and cleans up temporary cycle videos on exit or `Ctrl+C`.

---

## Prerequisites

- **Node.js** `>= 20` (ESM)
- **FFmpeg** on your `PATH` (or passed via `FFMPEG_PATH` / `--ffmpeg-path`)

On Windows (`cmd`):

```cmd
winget install Gyan.FFmpeg
```

---

## Installation

```cmd
git clone https://github.com/jaganganesh/timekeeper.git
cd timekeeper
npm install
```

---

## Usage

### Common Examples

```cmd
:: List all audio, breath, gradient, and use-case presets
node index.js --list-presets

:: Validate options and preview output paths without rendering
node index.js --duration 25m --audio brown --breath coherent --gradient radial --use-case focus --dry-run

:: Render a 10-second smoke test with radial gradient and brown noise
node index.js --duration 10s --audio brown --breath coherent --use-case focus --gradient radial --slug smoke-test

:: Render a 25-minute Pomodoro timer with brown noise and coherent breathing
node index.js --duration 25m --audio brown --breath coherent --gradient radial --use-case pomodoro

:: Render a 1-hour 30-minute dark-screen sleep timer with black noise and no chime
node index.js --hours 1 --minutes 30 --audio black --breath relax --gradient vertical --use-case sleep --no-chime

:: Render with custom gradient colors
node index.js --duration 15m --gradient diagonal --color-start "#0F172A" --color-end "#3B82F6" --audio pink

:: Generate YouTube metadata only (skips FFmpeg)
node index.js --duration 1h --audio pink --use-case focus --metadata-only
```

### CLI Flag Reference

| Flag                                       | Description                                                                             |
| :----------------------------------------- | :-------------------------------------------------------------------------------------- |
| `-d, --duration <val>`                     | Duration in seconds or shorthand (`25m`, `1h30m`, `45s`, `1500`)                        |
| `-H, -m, -s`                               | Explicit `--hours`, `--minutes`, `--seconds` components                                 |
| `-a, --audio <id>`                         | `brown`, `white`, `pink`, `black`, `ambient`, or `silent`                               |
| `-b, --breath <id>`                        | Breath cycle preset (`coherent`, `box`, `relax`, etc.)                                  |
| `-g, --gradient <style>`                   | Gradient style: `vertical`, `horizontal`, `diagonal`, or `radial` (default: `vertical`) |
| `-u, --use-case <id>`                      | YouTube SEO preset: `focus`, `breathwork`, `sleep`, or `pomodoro`                       |
| `--color-start` / `--color-end`            | Gradient hex colors (`#RGB` or `#RRGGBB`, default: `#0B111E` → `#1E3A5F`)               |
| `--text-color <hex>`                       | Override automatic WCAG contrasting text color                                          |
| `--font-family` / `--font-weight`          | Google Font family and weight `100`–`900` (default: `Plus Jakarta Sans`, `600`)         |
| `--font-size <int>`                        | Countdown font size (`24`–`600`)                                                        |
| `--font-path <path>`                       | Use a local `.ttf`/`.otf` font file instead of Google Fonts                             |
| `--custom-audio <path>`                    | Loop a local audio file instead of synthesized noise                                    |
| `--volume <num>`                           | Audio gain multiplier (`0 < volume <= 2`, default: `1`)                                 |
| `--width` / `--height` / `--fps` / `--crf` | Video dimensions (even integers), frame rate, and H.264 CRF quality                     |
| `--preset <name>`                          | FFmpeg `libx264` encoding preset                                                        |
| `--ffmpeg-path <path>`                     | Custom path to the `ffmpeg` executable                                                  |
| `--no-chime` / `--no-breath-cue`           | Disable completion chime or hide `Inhale`/`Hold`/`Exhale` text cues                     |
| `--metadata-only` / `--skip-metadata`      | Generate only `.metadata.txt` or only `.mp4`                                            |
| `--dry-run` / `--json`                     | Preview planned outputs or emit machine-readable JSON to `stdout`                       |
| `-o, --output-dir <dir>`                   | Custom output directory (default: `resources/output`)                                   |
| `--slug <name>` / `--title <text>`         | Custom output filename slug or YouTube title override                                   |
| `-l, --list-presets` / `-h, --help`        | List all configured presets or display full CLI help                                    |

---

## Project Structure

```text
timekeeper/
├── index.js                  # CLI entry point, argument parser & progress bar
├── configuration.js          # Defaults, audio profiles, breath & SEO presets
├── modules/
│   └── timerModule.js        # End-to-end orchestration & fail-fast validation
├── services/
│   ├── audioService.js       # FFmpeg audio filter graphs & 528 Hz chime builder
│   ├── videoService.js       # 2-pass breath gradient, fixed-slot clock & cue renderer
│   └── metadataService.js    # YouTube .metadata.txt formatter & atomic writer
├── libraries/
│   ├── ffmpegLibrary.js      # Bounded-buffer FFmpeg runner & progress parser
│   ├── fontLibrary.js        # Google Fonts .ttf fetcher & magic-byte cache
│   └── youtubeLibrary.js     # YouTube SEO title, tags, chapters & description builder
├── utils/
│   ├── colorUtil.js          # Hex/RGB math & WCAG contrast selection
│   ├── timeUtil.js           # Duration parsing, clocks & chapter math
│   └── fileUtil.js           # Windows-safe slugs, atomic writes & path escaping
└── tests/                    # Vitest regression suites (1:1 per module)
```

---

## Quality Gates & Testing

```cmd
npm run format
npm run check
```

Runs Prettier formatting, Oxlint static analysis, and the full Vitest regression suite. Husky pre-commit hooks enforce these checks before commits.

---

## Support & Sponsor

Timekeeper is free, open-source, and developed independently with zero telemetry or subscriptions. If this tool saves you rendering time or helps power your focus and breathwork videos, consider supporting its ongoing development:

- **[Sponsor on GitHub](https://github.com/sponsors/jaganganesh)** — Sponsorships directly fund ongoing FFmpeg and Node.js compatibility maintenance, new breathwork and gradient presets, and ambient audio synthesis improvements while keeping Timekeeper free and open-source.
- **Star & Fork** the repository on GitHub to help others discover the project.
- **Watch & Subscribe** on YouTube: **[BreatheAndCount](https://www.youtube.com/@BreatheAndCount)**.

---

## License & Policies

Copyright (C) 2027 Jagan Ganesh.

Timekeeper is free software licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**.

- [LICENSE](./LICENSE) — Full GPL-3.0-or-later license text
- [PRIVACY.md](./PRIVACY.md) — Privacy policy (100% local execution, optional Google Fonts fetch only)
- [TERMS.md](./TERMS.md) — Terms of use
