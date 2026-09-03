# Sound effects (SFX)

Named sound effects, produced by the shared audio engine (`scripts/audio.mjs` → `scripts/lib/sfx.mjs`). Two routes, tried in order per cue:

- **Free / CC-licensed retrieval (default) — search Pixabay and FreeSound** for each cue, download the top match. No API key required (but `$PIXABAY_API_KEY` / `$FREESOUND_API_KEY` improve results if set). Search-and-download, **not** generation.
- **Bundled library (fallback) — the 21-file library** (`assets/sfx/` + `manifest.json`): match each unresolved cue name, copy the matched file into the project. Offline, deterministic, free.

There is no `npx hyperframes sfx` command. SFX is never generated — it is retrieved (free sources) or taken from the bundled library.

## Cues — request → meta

Each line names the effects it wants: `lines[].sfx: ["whoosh", "ui click"]`. The engine flattens these into cues, resolves them (free retrieval first, then bundled library for any misses), dedupes identical `(id, name)` pairs (the same effect named twice downloads/copies once), and writes `audio_meta.sfx[]`:

```jsonc
{
  "id": "3",                       // joins the cue to the caller's model (frame / scene / segment)
  "name": "whoosh",
  "file": "assets/sfx/whoosh.mp3", // downloaded or copied, relative to project root
  "source": "free" | "local",      // which route resolved it
  "offset_s": 0,                   // delay from the line's start
  "duration_s": 0.57,
  "volume": 0.35                   // SFX sit UNDER voice + BGM
}
```

A cue that matches nothing is **skipped** (recorded as an anomaly); SFX never blocks a render.

## Free / CC-licensed retrieval (default)

`searchFreeMedia(name, "sound_effects", { limit: 3 })` searches Pixabay and FreeSound for each cue. Top hit → `assets/sfx/<slug>.mp3`. `duration_s` comes from the result (else 1.0). Name effects concretely (`glass shatter`, not `dramatic sound`); a vague query returns a poor match.

### Free SFX sources

| Source     | API key env          | License            | Notes                                   |
| ---------- | -------------------- | ------------------ | --------------------------------------- |
| Pixabay    | `$PIXABAY_API_KEY`   | Pixabay Content License | API preferred; falls back to scrape    |
| FreeSound  | `$FREESOUND_API_KEY` | CC BY / CC0        | API v2 preferred; falls back to scrape   |

API keys are optional — the engine falls back to scraping when they're absent.

## Bundled library (fallback for unresolved cues)

21 curated files in `assets/sfx/`, indexed by `manifest.json` — `{ file, duration, description }` per key (e.g. `whoosh`, `pop`, `click`, `chime`, `riser`, `impact-bass-1`, `glitch-1`, `typing`, …). A cue name resolves by **manifest key, file basename, or slug**, so `whoosh`, `whoosh.mp3`, or `"ui click"` (→ slug) all match. Matched files are copied into the project's `assets/sfx/`; `duration_s` comes from the manifest, so timing is known **offline** — e.g. `riser` is 10.03s, so trigger it at `climax − 10.03s`. The manifest's `description` field carries placement hints per effect; read `assets/sfx/manifest.json` for the full set and usage.

## Rules

- **Volume ~0.35.** SFX must sit under narration and BGM, not fight them.
- **No match → skip, don't fail.** A missing effect logs an anomaly and moves on; never a render blocker.
- **Retrieval (free sources) or bundled library — never generation.** You search free catalogs by text, or match a name against the 21-file manifest.
- **One asset per distinct name.** Reuse across lines is deduped to a single download/copy, many cues.
- **Free retrieval first, then bundled library.** Cues that free sources resolve are not re-resolved by the library; cues that miss go to the library.
