// sfx.mjs — sound effects for the media audio engine. Two routes:
//
//   Free / CC-licensed retrieval (default) — search Pixabay and FreeSound for
//        each cue, download the top match. No API key required (but
//        $PIXABAY_API_KEY / $FREESOUND_API_KEY improve results if set).
//   Bundled library (fallback) — resolve cues against the bundled 21-file
//        library (assets/sfx/manifest.json), copying matched files into the
//        project. Offline, deterministic, free.
//
// A cue that matches nothing is skipped (recorded as an anomaly); SFX never
// blocks a render. Every cue sits at volume ~0.35, under voice + BGM.

import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { downloadTo, searchFreeMedia } from "./free-media.mjs";

const SFX_VOLUME = 0.35;
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "x";
const r3 = (x) => Number(x.toFixed(3));

// cues: [{ id, name }] (id = the line/frame/scene the cue fires in). Returns
// { sfx: [{ id, name, file, source, offset_s, duration_s, volume }], anomalies }.
export async function resolveSfx({ cues, hyperframesDir, sfxLibDir }) {
  const sfx = [];
  const anomalies = [];
  const destDir = join(hyperframesDir, "assets", "sfx");

  // Dedupe identical (id,name) cues — the same effect named twice in one line
  // downloads/copies once.
  const seen = new Set();
  const uniq = cues.filter((c) => {
    const k = `${c.id}:${c.name}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  // ── free / CC-licensed retrieval (Pixabay, FreeSound) ──
  for (const { id, name } of uniq) {
    try {
      const results = await searchFreeMedia(name, "sound_effects", { limit: 3 });
      if (!results.length) {
        // Fall through to the bundled library below
        continue;
      }
      const top = results[0];
      const file = `assets/sfx/${slug(name)}.mp3`;
      await downloadTo(top.audio_url, join(hyperframesDir, file));
      sfx.push({
        id,
        name,
        file,
        source: "free",
        offset_s: 0,
        duration_s: typeof top.duration === "number" ? r3(top.duration) : 1.0,
        volume: SFX_VOLUME,
      });
    } catch (e) {
      anomalies.push(`sfx "${name}" (id ${id}): retrieval failed — ${e.message}`);
    }
  }

  // ── fallback: bundled library for cues not resolved by free retrieval ──
  const resolved = new Set(sfx.map((s) => s.name));
  const remaining = uniq.filter((c) => !resolved.has(c.name));
  if (remaining.length === 0) return { sfx, anomalies };
  const manifestPath = join(sfxLibDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    if (remaining.length)
      anomalies.push(`no SFX library at ${sfxLibDir} — unresolved cues dropped`);
    return { sfx, anomalies };
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (e) {
    anomalies.push(`SFX manifest parse failed (${e.message}) — all cues dropped`);
    return { sfx, anomalies };
  }
  // Build lookups: by manifest key, by file basename, and by slug of either, so
  // a cue can name "whoosh", "whoosh.mp3", or "ui click" (→ slug match).
  const byKey = new Map();
  for (const [key, entry] of Object.entries(manifest)) {
    if (!entry?.file || !isFinite(entry.duration)) continue;
    const rec = { key, file: entry.file, duration: entry.duration };
    byKey.set(key, rec);
    byKey.set(entry.file, rec);
    byKey.set(slug(key), rec);
    byKey.set(slug(entry.file.replace(/\.\w+$/, "")), rec);
  }
  mkdirSync(destDir, { recursive: true });
  for (const { id, name } of remaining) {
    const hit = byKey.get(name) ?? byKey.get(slug(name));
    if (!hit) {
      const known = [...new Set([...byKey.values()].map((v) => v.key))].slice(0, 8).join(", ");
      anomalies.push(
        `sfx "${name}" (id ${id}): not in bundled library — skipped (have: ${known}…)`,
      );
      continue;
    }
    const src = join(sfxLibDir, hit.file);
    const destRel = `assets/sfx/${hit.file}`;
    const dest = join(hyperframesDir, destRel);
    // The bundled library may be incomplete: some installs of the skill ship
    // manifest.json without the actual mp3s. Pushing an sfx entry that points at
    // a file we never copied produces a dangling reference that silently drops
    // downstream ("not on disk"). Surface it as a loud anomaly and skip the cue
    // instead, so the audio_meta never references a missing file.
    if (!existsSync(dest)) {
      if (!existsSync(src)) {
        anomalies.push(
          `sfx "${name}" (id ${id}): bundled file ${hit.file} missing from the offline ` +
            `library (${sfxLibDir}) — skipped. Reinstall the media-use skill to ` +
            `restore assets/sfx/*.mp3.`,
        );
        continue;
      }
      copyFileSync(src, dest);
    }
    sfx.push({
      id,
      name,
      file: destRel,
      source: "local",
      offset_s: 0,
      duration_s: r3(hit.duration),
      volume: SFX_VOLUME,
    });
  }
  return { sfx, anomalies };
}
