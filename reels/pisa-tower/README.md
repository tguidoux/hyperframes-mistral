# Reel — La tour de Pise ne tombera pas (9:16)

A 39-second vertical explainer (1080×1920, 30 fps) on why the Leaning Tower of Pisa has not
fallen: soft soil on one side, floors built taller on the other to compensate, a century-long
pause that let the ground settle, and a centre of gravity that still sits over the base.
French voiceover, captions synced to every word.

## Rebuild it

```bash
# 1. Voiceover + word timings (writes assets/voiceover.mp3 and assets/transcript.json)
MISTRAL_API_BASE=http://<mistral-proxy>:<port> node scripts/make-voiceover.mjs
#    Without MISTRAL_API_BASE the call goes to https://api.mistral.ai and needs MISTRAL_API_KEY.

# 2. Captions, from the timed words (writes compositions/captions.html)
node scripts/build-captions.mjs

# 3. Gate, then render
npx hyperframes lint
npx hyperframes check --json
npx hyperframes render --quality delivery --workers 1 -o ../../export/reel-pisa-tower.mp4
```

`assets/voiceover.mp3`, `assets/transcript.json` and `assets/caption-groups.json` are committed,
so the project previews and renders without any network access. Re-running step 1 replaces the
voice and the word timings with a new read of the same script; the caption groups in
`assets/caption-groups.json` are word-index ranges into `transcript.json`, so re-check them
(`node -e` helper below) and re-run step 2 right after.

## Structure

| File | Role |
| --- | --- |
| `index.html` | Root: brand variables, the five scene hosts, the captions host, the voiceover |
| `compositions/scene-hook.html` | 0–6.3 s: the tower rises and leans 4°; "Pourquoi ?" lands on it |
| `compositions/scene-soil.html` | 6.3–11.5 s: cut-away of the sandy soil giving way on one side |
| `compositions/scene-architects.html` | 11.5–18.3 s: the upper floors built taller on one side (the curve) |
| `compositions/scene-pause.html` | 18.3–25.3 s: the century of pause on a timeline rail; grains settle |
| `compositions/scene-outro.html` | 25.3–39.2 s: 4°, 15 cm straighter, the centre of gravity over the base, closing line |
| `compositions/captions.html` | Generated: one captions track, 24 groups, each word lit as it is spoken |
| `script.txt` | The narration, one paragraph |
| `assets/caption-groups.json` | The 24 caption groups with their word timings |

## Assumptions made

- **No raw-footage folder or style sheet was provided.** The topic was drawn at random from a
  seeded list (seed: the request date, 2026-12-24), which picked "the Leaning Tower of Pisa
  will not fall". The bee-language reel was excluded from the draw.
- **Look**: the repository's `DESIGN.md` is the style sheet. Warm neutral ground `#f6f5f1`,
  ink `#1a1a1a`, green accent `#1a7a0a`, amber accent `#d97706`, Inter for display and body,
  IBM Plex Mono for labels, 1 px borders and no shadows. Each colour and font is a root
  variable in `index.html`, so the reel re-brands from Studio's Variables panel. One
  adjustment: where the narration highlights a word, the text turns amber, and the palette's
  `#d97706` only reaches 2.9:1 on the ground colour, so the highlight uses `#b45309`
  (`--syntax-tag` in the same palette, 4.6:1). `#d97706` itself stays on the tower bands and
  the soil grains, where it is a fill and not text.
- **Voice**: Voxtral `voxtral-mini-tts-2603`, voice `fr_marie_curious`, normalised to
  −16.4 LUFS (target −16, crest-limited). The read is 38.6 s; the reel is 39.2 s.
- **Word timings**: Mistral's transcription endpoint returns timed *segments*, not words, for
  this model. Each segment's words are spread over its measured span by syllable weight, the
  method `references/captions.md` prescribes for unspaced scripts, so every word stays inside
  its measured segment. The transcription reads "800", "4", "20" and "15" where the script
  spells them out; the captions show the digits.
- **Sound**: voiceover only, as the brief asked for no audio bed.
- **Captions** sit in the overlay, with no reserved band at the bottom of the frame: their
  bottom edge stays at y 1224, above the 1248 px limit every 9:16 platform leaves clear, and
  they are centred on x 450 to clear TikTok's action rail below y 840. Titles sit inside
  x 120–888 (the YouTube Shorts clear band) and, above y 560, inside x 120–780 (TikTok's).
  Of the 24 groups, 23 hold 2–6 words; "Pourquoi ?" is on its own because the voice pauses
  0.6 s on either side of it, and merging it with the next phrase would show that phrase
  0.6 s before it is spoken.
- **Lint**: `check` reports 0 errors and 0 warnings. `lint` reports 0 errors and three
  structural warnings: `captions.html` is one file with 24 timed groups (the caption-track
  pattern the playbook prescribes), and `scene-outro.html` carries four timed text blocks.
