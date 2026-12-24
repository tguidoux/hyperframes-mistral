# Reels: default playbook for agents

This is the default procedure for a request like "make a vertical reel". It is written for the
swarm agent pods (super6c: arm64 Raspberry Pi, 3 GiB memory limit, no image input). Every fact
below was checked on a real run, so use it as written and don't re-check it. The repository
rules in [../CLAUDE.md](../CLAUDE.md) and the `/hyperframes` skill still apply. This file only
removes the discovery work.

## Defaults when the request leaves something unspecified

| Input                             | Default                                                                                                                                                                                                                                      |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Raw footage" (« vidéos brutes ») | A file or URL given in the task. Otherwise there is none: write a 25–40 s French script and generate the voice (step 2). Don't search the disk for it.                                                                                       |
| Style sheet (« fiche de style »)  | A file given in the task. Otherwise [../DESIGN.md](../DESIGN.md): ground `#f6f5f1`, ink `#1a1a1a`, accents `#1a7a0a` / `#d97706`, Inter + IBM Plex Mono, 1 px borders, 12 px radius, no shadows. Expose colours and fonts as root variables. |
| Topic                             | Pick one at random from [topics.txt](topics.txt), seeded with the request date. Skip topics that already have a `reels/<slug>/` folder, and say which one you picked.                                                                        |
| Format                            | 1080×1920, 30 fps, 25–40 s, French.                                                                                                                                                                                                          |
| Project folder                    | `reels/<slug>/`. The MP4 goes to `export/reel-<slug>.mp4`. Both `export/` and `reels/*/snapshots/` are git-ignored.                                                                                                                          |
| Live preview before the render    | Start it, give the URL and the snapshot list in a message, then continue unless someone answers.                                                                                                                                             |
| Upload                            | opens3, `s3://public/swarm/reels/reel-<slug>.mp4` (step 7).                                                                                                                                                                                  |

## 0. Branch

Base your work branch on `main`. If `main` doesn't have this file or the `reels/` ignore
rules yet, add the ignore block shown in step 8 to `.gitignore` in your own PR.

## 1. Environment (set this once, in every shell)

`/home/agent` is group- and other-writable (mode 2777). The HyperFrames CLI refuses to install or
run code from a path under it, and there is no Chrome Headless Shell for linux/arm64. Use a private
`HOME`, a cache under the sticky `/tmp`, and the Playwright Chromium the image ships:

```bash
mkdir -p -m 700 /home/agent/.hf-home /tmp/hf-cache
export HOME=/home/agent/.hf-home HYPERFRAMES_CACHE_DIR=/tmp/hf-cache
export HYPERFRAMES_BROWSER_PATH="$(ls -d /opt/ms-playwright/chromium-*/chrome-linux-arm64/chrome | head -1)"
export MISTRAL_API_BASE="http://${MISTRAL_PROXY_SERVICE_HOST}:${MISTRAL_PROXY_SERVICE_PORT}"
hf() { node /home/agent/tguidoux/hyperframes-mistral/skills/hyperframes/scripts/plugin-cli.mjs "$@"; }
```

- **Never run `bun install` or `bun run build`.** The monorepo build went over 3 GiB and the pod was
  OOMKilled. The `hf` launcher runs the published CLI pinned by the plugin manifest, and nothing
  needs building. Bun isn't installed either, and its installer fails because `unzip` is missing.
- Python isn't installed. Write helper scripts in Node.
- You can't view images. Check frames by measuring them: `hf snapshot --elements`, the `check`
  JSON, and ffmpeg pixel statistics.

## 2. Voice and word timings (Voxtral through the in-cluster proxy, no key needed)

`$MISTRAL_API_BASE` is a Mistral-compatible proxy that needs no key.

- TTS: `POST /v1/audio/speech` with `{"model":"voxtral-mini-tts-2603","input":…,"voice_id":"fr_marie_curious","response_format":"mp3"}`.
  The response is JSON, and the audio is in base64 in `audio_data`.
- Transcription: `POST /v1/audio/transcriptions` (multipart) with `model=voxtral-mini-transcribe-3-1`,
  `language=fr`, `timestamp_granularities[]=segment`. Word granularity is refused. Spread each
  segment over its words by syllable weight, so every word stays inside its measured segment.
- Copy the working implementation in `reels/bee-language/scripts/make-voiceover.mjs` (TTS,
  transcription and word spreading) and `scripts/build-captions.mjs` (caption groups). If the task
  provides raw audio, skip the TTS call and transcribe that file instead.
- Normalise the voice once `index.html` exists (step 3). Before that, the command fails with "No
  composition found": `hf normalize-audio --target voiceover --lufs=-16 --write`.

## 3. Composition patterns that pass `lint` and `check` the first time

- Use `hf init` for a portrait scaffold, then one root `index.html` with one sub-composition per beat
  (`compositions/scene-*.html`, roughly 6–9 s each). Give each scene its own `data-start`
  slot with no overlap, and keep the times inside a scene local to that scene. A single big file trips
  `timeline_track_too_dense` and `composition_file_too_large`.
- GSAP animates a `.inner` child, never the `.clip` itself. Each `.clip` is one positioned block,
  and clips never nest. Set initial states with `gsap.set()` outside the timeline.
- For transforms on SVG elements, use `svgOrigin: "x y"` and not `transformOrigin` in px.
- Captions: one captions host with `data-track-kind="captions"`, groups of 2–6 words broken at
  phrase boundaries, and the hard-kill on `.cap-box`. They are an overlay with no reserved band:
  keep the bottom edge at y ≤ 1240, the box at most about 760 px wide and centred near x 450
  (TikTok's rail below y 840). Use a dark box at opacity 0.9 or more, a highlighted word such as
  `#8be28a`, and at least 4.5:1 contrast.
- Keep labels at 28 px or more. Titles stay inside x 120–888, and **inside x 120–780 above
  y 560** (TikTok). For example, use `left:120px; right:300px` with titles of about 76 px. Keep a dark element on screen right
  up to each seam: a frame that is all ground colour gets flagged as a blank span.
- `data-duration` of the `<audio>` element is the measured duration (`ffprobe`).

## 4. Gates

```bash
hf lint && hf check --json        # both must report 0 errors; fix warnings about layout and contrast too
hf snapshot --at 1,4,8,12,16,20,24,28
```

## 5. Live preview

Run `hf preview --background` from the project folder. It prints a `127.0.0.1:<port>/?hf_key=…`
URL, and the key expires after one hour. People reach it by forwarding that port through the pod's
VS Code tunnel (`https://vscode.dev/tunnel/<agent-name>`, Ports tab). Post the URL, the port and
the snapshot list in a message before rendering. Stop the preview after the render.

## 6. Render

```bash
mkdir -p ../../export
hf render --quality delivery --workers 1 -o ../../export/reel-<slug>.mp4
ffprobe -v error -show_entries format=duration:stream=width,height,codec_name -of compact ../../export/reel-<slug>.mp4
```

Use only one worker: more Chromium instances don't fit in 3 GiB. A 30 s reel takes a few minutes.

## 7. Upload to opens3

Every agent shell gets `OPENS3_*` and `AWS_*` from `/etc/swarm/agent-config/opens3.env`. If they
are missing, run `set -a; . /etc/swarm/agent-config/opens3.env; set +a`. The key can write only
under `s3://public/swarm/`. The image has no aws CLI, so use curl:

```bash
key="${OPENS3_PREFIX}reels/reel-<slug>.mp4"
curl -fsS --aws-sigv4 "aws:amz:${AWS_REGION}:s3" --user "${AWS_ACCESS_KEY_ID}:${AWS_SECRET_ACCESS_KEY}" \
  -H "x-amz-content-sha256: UNSIGNED-PAYLOAD" -H "Content-Type: video/mp4" \
  -T "../../export/reel-<slug>.mp4" "${OPENS3_ENDPOINT}/${OPENS3_BUCKET}/${key}"
curl -sI "${OPENS3_PUBLIC_URL}/${key}" | head -1   # expect 200; this public URL is the deliverable
```

Never print, log or commit the key.

## 8. Deliverables

- Open a PR with `reels/<slug>/`: the source, `script.txt`, `assets/voiceover.mp3`,
  `assets/transcript.json`, the scripts, and a README that lists the assumptions. Don't commit the MP4.
  The root `.gitignore` ignores `compositions/`. If `main` doesn't have this block yet, add it:

  ```gitignore
  reels/*/snapshots/
  export/
  !reels/*/compositions/
  ```

- The final answer gives the topic, the assumptions, the preview URL and port, the snapshots, the MP4
  path, the PR URL and the public opens3 URL.
