# Reel — Le langage des abeilles (9:16)

A 30-second vertical explainer (1080×1920, 30 fps) on the waggle dance: how a returning
forager tells the hive where the nectar is. French voiceover, captions synced to every word.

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
npx hyperframes render --quality delivery --workers 1 -o ../../export/reel-bee-language.mp4
```

`assets/voiceover.mp3` and `assets/transcript.json` are committed, so the project previews and
renders without any network access. Re-running step 1 replaces them with a new read of the same
script, which changes the word timings; re-run step 2 right after.

## Structure

| File | Role |
| --- | --- |
| `index.html` | Root: brand variables, the four scene hosts, the captions host, the voiceover |
| `compositions/scene-hook.html` | 0–6.9 s: the hook line, a bee arrives, the hive builds and the forager comes home |
| `compositions/scene-dance.html` | 6.9–15.7 s: the round dance (nectar nearby), then the waggle figure eight |
| `compositions/scene-direction.html` | 15.7–23.7 s: the angle to the sun gives the direction; the waggle length gives the distance |
| `compositions/scene-outro.html` | 23.7–30 s: the map, drawn in a few seconds |
| `compositions/captions.html` | Generated: one captions track, 18 groups, each word lit as it is spoken |
| `script.txt` | The narration, one paragraph |
| `assets/caption-groups.json` | The 18 caption groups with their word timings |

## Assumptions made

- **No raw-footage folder or style sheet was provided.** The topic was drawn at random from a
  seeded list (seed: the request date), which picked "the language of bees".
- **Look**: the repository's `DESIGN.md` is the style sheet. Warm neutral ground `#f6f5f1`,
  ink `#1a1a1a`, green accent `#1a7a0a`, amber accent `#d97706` (the palette's number colour),
  Inter for display and body, IBM Plex Mono for labels, 12 px radii and 1 px borders, no
  shadows. Each is a root variable in `index.html`, so the reel re-brands from Studio's
  Variables panel.
- **Voice**: Voxtral `voxtral-mini-tts-2603`, voice `fr_marie_curious` (a curious storyteller).
- **Word timings**: Mistral's transcription endpoint returns timed *segments*, not words, for
  this model. Each segment's words are spread over its measured span by syllable weight, the
  method `references/captions.md` prescribes for unspaced scripts, so every word stays inside
  its measured segment.
- **Sound**: voiceover only. The brief asked for the narration as the main track and no music
  source was available; the voice is normalised to −16 LUFS, crest −1.5 dBTP.
- **Captions** sit in the overlay, with no reserved band at the bottom of the frame: their
  bottom edge stays at y 1224, above the 1248 px limit every 9:16 platform leaves clear, and
  they are centred on x 450 to clear TikTok's action rail below y 840.
