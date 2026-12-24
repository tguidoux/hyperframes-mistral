# Requirements & Caches

## Credential & key priority

Keys resolve in this order — **first match wins**:

| Provider                         | Resolution order (first non-empty wins)                                                                                                                                                                                                     | Local deps when used                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| **Mistral Voxtral** (TTS, first) | `$MISTRAL_API_KEY`                                                                                                                                                                                                                          | none (REST)                                      |
| **HeyGen** (TTS fallback)        | `$HEYGEN_ACCESS_TOKEN` → the `~/.hyperframes/credentials` login → `$HEYGEN_API_KEY` → `$HYPERFRAMES_API_KEY` → a saved API key → a project `.env` key when nothing is saved (`$HYPERFRAMES_CONFIG_DIR` overrides the root; dev uses `dev/`) | none (REST)                                      |
| **ElevenLabs** (TTS fallback)    | `$ELEVENLABS_API_KEY`                                                                                                                                                                                                                       | `pip install elevenlabs`                         |
| **Pixabay** (BGM retrieval)      | `$PIXABAY_API_KEY` (optional — falls back to scrape)                                                                                                                                                                                        | none (REST)                                      |
| **FreeSound** (BGM retrieval)    | `$FREESOUND_API_KEY` (optional — falls back to scrape)                                                                                                                                                                                      | none (REST)                                      |
| **Lyria** (BGM fallback)         | `$GEMINI_API_KEY` → `$GOOGLE_API_KEY`                                                                                                                                                                                                       | `pip install google-genai`                       |
| **Kokoro** (TTS, no key)         | always — final voice fallback                                                                                                                                                                                                               | `pip install kokoro-onnx soundfile`              |
| **MusicGen** (BGM, no key)       | always — final music fallback                                                                                                                                                                                                               | `pip install transformers torch soundfile numpy` |

`hyperframes auth login` (browser OAuth) is the recommended setup: one sign-in, every project, no per-repo `.env`. An OAuth login is sent as `Authorization: Bearer`; an API key as `X-Api-Key`; only OAuth is tagged with `X-HeyGen-Source: cli`. The server decides HyperFrames eligibility and charges; API keys use API billing. An expired or foreign OAuth session requires refresh/sign-in and never selects a saved API key. BGM retrieval uses free / CC-licensed sources (Pixabay, FreeSound, Incompetech) and SFX uses Openverse — no HeyGen credential needed. With no TTS provider key, voice runs fully locally (Kokoro) — `hyperframes doctor` reports whether those local deps are installed.

## Model caches & system dependencies

Each command downloads its own model on first run and caches it under `~/.cache/hyperframes/`:

- **TTS (Voxtral)** — needs `$MISTRAL_API_KEY`; no local deps; `ffmpeg` on PATH to normalize the response to `.wav`. Voice auto-picked by language + tone (see `tts.md`).
- **TTS (HeyGen)** — no local deps; needs a HeyGen credential + `ffmpeg` on PATH (to transcode the mp3 response to `.wav`). Credential resolves like the CLI: the priority above; run `npx hyperframes auth login` for its isolated OAuth store. An OAuth login is sent as `Authorization: Bearer`; an API key as `X-Api-Key`; only OAuth includes `X-HeyGen-Source: cli`; the server selects billing from the verified credential.
- **TTS (ElevenLabs)** — same as HeyGen: API key + `ffmpeg`.
- **TTS (Kokoro)** — Kokoro-82M (~311 MB) + voices (~27 MB) in `tts/`. Requires Python 3.8+ with `kokoro-onnx` and `soundfile` (`pip install kokoro-onnx soundfile`). Non-English text also needs `espeak-ng` system-wide.
- **BGM retrieval (free sources)** — no local deps. API keys (`$PIXABAY_API_KEY`, `$FREESOUND_API_KEY`) optional.
- **BGM (Lyria)** — needs `$GEMINI_API_KEY` or `$GOOGLE_API_KEY` + `pip install google-genai`. No local model cache.
- **BGM (MusicGen)** — `pip install transformers torch soundfile`. `facebook/musicgen-small` (~300 MB) cached under `~/.cache/huggingface/` on first run.
- **Transcribe** — Whisper model size depending on choice (75 MB – 3.1 GB) in `whisper/`, downloaded from HuggingFace on first use. `whisper.cpp` itself is NOT bundled: the CLI resolves it from PATH, installs via Homebrew (macOS), or builds it from source with git+cmake on first use (`$HYPERFRAMES_WHISPER_PATH` overrides).
- **Remove-background** — `u2net_human_seg` (~168 MB ONNX) in `background-removal/models/`. Peak inference RAM ~1.5 GB.

Run `npx hyperframes doctor` if a command fails because of a missing dependency.
