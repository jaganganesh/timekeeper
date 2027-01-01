# Privacy Policy for Timekeeper

**Effective Date:** January 1, 2027  
**Project:** Timekeeper (`v0.1.0`)  
**Maintainer:** Jagan Ganesh  
**Repository:** https://github.com/jaganganesh/timekeeper  
**Channel:** BreatheAndCount (https://www.youtube.com/@BreatheAndCount)

## 1. Overview

Timekeeper is a local-first, open-source CLI video and metadata generator. It does not operate backend servers, collect analytics, or track usage.

## 2. Local Processing & Output Files

- All video rendering, audio synthesis, breath-gradient calculation, and `.metadata.txt` SEO sheet generation happen locally on your machine using Node.js and FFmpeg.
- Generated `.mp4` videos and `.metadata.txt` files are written only to your configured output directory (default: `resources/output/`).
- Any custom audio (`--custom-audio`) or local font (`--font-path`) files you supply remain on your machine.

## 3. Optional Network Requests (Google Fonts)

- If you do not supply `--font-path`, Timekeeper may download the requested Google Font `.ttf` file and cache it locally under `resources/fonts/` with magic-byte verification.
- Standard HTTP/TLS request metadata (such as your IP address and user agent) is handled by Google's servers under Google's privacy policy when that fetch occurs.
- To run completely offline without font downloads, pass a local font via `--font-path`.

## 4. Third-Party Links & Sponsorships

- Links to GitHub Sponsors (`https://github.com/sponsors/jaganganesh`), GitHub issues, or YouTube (`https://www.youtube.com/@BreatheAndCount`) open external services governed by their respective privacy policies.

## 5. Contact & Source Notice

- Repository & Issues: https://github.com/jaganganesh/timekeeper/issues
- This document is a developer-authored policy draft for the repository and is not formal legal advice.
