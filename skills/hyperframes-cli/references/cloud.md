# Rendering — local FFmpeg (always)

HyperFrames renders locally using **FFmpeg** — no cloud rendering service, no credits, no external infrastructure. The capture engine (Puppeteer + Chromium) renders each frame, then FFmpeg encodes the video.

```bash
npx hyperframes render              # render to renders/output.mp4
```

## When to use local, Lambda, or Cloud Run

- **`hyperframes render`** (local, FFmpeg): the only default. Use while authoring and for final renders. Requires local Chrome/FFmpeg (the CLI checks for them).
- **`hyperframes lambda render`**: bring-your-own-AWS distributed rendering with chunked parallelism. Only worth it when you've already invested in AWS (see `lambda.md`).
- **`hyperframes cloudrun render`**: bring-your-own-GCP distributed rendering through Cloud Run and Workflows. Use only when GCP ownership is explicit (see `cloudrun.md`).

There is no HeyGen-hosted cloud rendering. All rendering is local FFmpeg or self-managed cloud (Lambda / Cloud Run).

## Prerequisites

The CLI auto-detects Chrome/Chromium and FFmpeg. If either is missing:

```bash
# macOS
brew install chromium ffmpeg

# Ubuntu/Debian
sudo apt install chromium-browser ffmpeg

# Or let the CLI diagnose:
npx hyperframes doctor    # checks and reports what's missing
```

## The render pipeline

`hyperframes render` runs end-to-end locally:

1. **Resolve the project**: a local directory (default `.`).
2. **Auto-detect aspect ratio** from the entry HTML's `data-width`/`data-height`.
3. **Capture frames**: Puppeteer drives headless Chromium, seeking the timeline frame-by-frame and capturing each frame to a PNG.
4. **Encode**: FFmpeg stitches the PNG sequence into a video, mixing any audio tracks (voiceover, BGM, SFX).
5. **Output**: the finished video is written to `renders/`.

## Render options

| Flag                   | Default                     | Meaning                                                                                                                        |
| ---------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `--fps`                | `30`                        | Frames per second, 1–240.                                                                                                      |
| `--quality`            | `standard`                  | `draft`, `standard`, or `high` (affects CRF/encoding preset).                                                                  |
| `--format`             | `mp4`                       | `mp4`, `webm`, or `mov` (webm/mov carry alpha).                                                                                |
| `--resolution`         | `1080p`                     | `1080p` or `4k`.                                                                                                               |
| `--aspect-ratio`       | auto                        | `16:9`, `9:16`, or `1:1`. Auto from a local project's `data-width`/`data-height`.                                              |
| `--composition` / `-c` | `index.html`                | Entry HTML file.                                                                                                               |
| `--output` / `-o`      | `renders/output.mp4`        | Output destination.                                                                                                            |

```bash
npx hyperframes render . \
  --composition compositions/intro.html \
  --output ./renders/intro.mp4

npx hyperframes render --quality high --fps 60
```

## Templates and variables

Local rendering supports [composition variables](../../hyperframes-core/references/variables-and-media.md#variables): declare `data-composition-variables` on the composition, then fill them at render time.

```bash
npx hyperframes render --variables '{"title":"Q4 Recap","theme":"dark"}'
npx hyperframes render --variables-file ./vars.json
npx hyperframes render --variables '{"title":"Q4 Recap"}' --strict-variables
```

The CLI validates `--variables` against the declared schema before rendering.

## Audio mixing

FFmpeg mixes all audio tracks during encoding:

- **Voiceover** (`assets/voice/*.wav`) — one per line, concatenated on the timeline.
- **BGM** (`assets/bgm/track.mp3` or `.wav`) — ducked under voice if present.
- **SFX** (`assets/sfx/*.mp3`) — cued at specific timestamps, volume ~0.35.

No external audio service is involved — FFmpeg handles the entire mix locally.

## Distributed rendering (self-managed)

For high-volume or parallel rendering, use your own cloud infrastructure:

- **AWS Lambda**: `hyperframes lambda render` — chunked parallelism across Lambda functions (see `lambda.md`).
- **Google Cloud Run**: `hyperframes cloudrun render` — distributed rendering through Cloud Run + Workflows (see `cloudrun.md`).

Both use FFmpeg under the hood — the same encoding pipeline as local rendering, just distributed across cloud instances you control.

Full flag reference: docs `/packages/cli#hyperframes-render`.
