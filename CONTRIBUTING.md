# Contributing to Timekeeper

Thank you for your interest in contributing to **Timekeeper**! Whether you are fixing a bug, adding a breathwork or gradient preset, or improving documentation, this guide outlines how to get started and keep the codebase consistent.

---

## Prerequisites

- **Node.js** `>= 20` (ESM)
- **FFmpeg** installed and available on your `PATH` (or configured via `FFMPEG_PATH` / `--ffmpeg-path`)

---

## Local Setup

```cmd
git clone https://github.com/jaganganesh/timekeeper.git
cd timekeeper
git checkout develop
npm install
```

---

## Branch & Pull Request Workflow

- Always branch off `develop` for features, bug fixes, and documentation updates—never commit directly to `main`.
- Open Pull Requests targeting `develop`. Releases to `main` are handled via a dedicated `develop` → `main` Pull Request.
- Keep commits focused and follow **Conventional Commits** (e.g., `feat(video): ...`, `fix(audio): ...`, `docs(readme): ...`, `test(cli): ...`).
- Every source module under `utils/`, `libraries/`, `services/`, `modules/`, and `index.js` must have matching **Vitest** regression tests under `tests/`.

---

## Coding Standards

- **Pure ESM:** Use standard ES module syntax (`import` / `export`) with explicit `.js` file extensions.
- **Fail-Fast Validation:** Validate all inputs, numeric ranges, hex colors, and preset keys (using `Object.hasOwn(...)` for dictionary lookups to prevent prototype-key bypasses) before spawning FFmpeg or performing network/disk I/O.
- **Safe Subprocess Execution:** Always invoke FFmpeg with `shell: false`, `windowsHide: true`, bounded output buffers, and proper filtergraph/path escaping (including Windows drive colons).
- **Atomic I/O & Cleanup:** Write generated files atomically and remove temporary files inside `finally` blocks.
- **Zero Telemetry:** Do not introduce analytics, tracking, or unnecessary outbound network calls.

---

## Verification Before Opening a PR

Run the full local quality gate (Prettier, Oxlint, and Vitest) along with a short end-to-end smoke test:

```cmd
npm run format
npm run check
node index.js --duration 10s --audio brown --breath coherent --use-case focus --gradient radial --slug pr-smoke-test
```

Verify that the rendered video counts down smoothly to `00:00` with steady digits and clean audio, then delete any generated smoke-test artifacts before committing:

```cmd
del resources\output\pr-smoke-test.mp4 resources\output\pr-smoke-test.metadata.txt
```

Husky pre-commit hooks automatically enforce formatting, linting, and tests before commits.

---

## Licensing

By contributing to Timekeeper, you agree that your contributions will be licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**. See [LICENSE](./LICENSE) for details.
