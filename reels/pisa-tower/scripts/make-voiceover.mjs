#!/usr/bin/env node
// Generates the French voiceover for this reel and writes word timings.
//
//   node scripts/make-voiceover.mjs
//
// Audio:  assets/voiceover.mp3   (Voxtral TTS, model voxtral-mini-tts-2603)
// Words:  assets/transcript.json ([{ id, text, start, end }, …])
//
// The API base URL comes from MISTRAL_API_BASE (no trailing slash), defaulting to
// Mistral's public endpoint. MISTRAL_API_KEY is optional: when it is set it is sent as
// a Bearer token, which a proxy without auth does not need. The Mistral transcription
// endpoint returns timed segments, not words: each segment is spread over its words by
// syllable weight (the method references/captions.md prescribes for unspaced scripts),
// which keeps every word inside its measured segment.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const assetsDir = join(projectDir, "assets");
const DEFAULT_BASE = "https://api.mistral.ai";

export function mistralApiBase(env = process.env) {
  const raw = env.MISTRAL_API_BASE ?? DEFAULT_BASE;
  return String(raw).replace(/\/+$/, "");
}

export function voxtralHeaders(env = process.env) {
  const headers = { "Content-Type": "application/json" };
  if (env.MISTRAL_API_KEY) headers.Authorization = `Bearer ${env.MISTRAL_API_KEY}`;
  return headers;
}

// French syllable weight: vowel groups count once; a final silent e does not count.
export function syllableCount(word) {
  const clean = word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z]/g, "");
  if (!clean) return 1;
  const withoutFinalE = clean.length > 2 && clean.endsWith("e") ? clean.slice(0, -1) : clean;
  const groups = withoutFinalE.match(/[aeiouy]+/g);
  const count = groups ? groups.length : 1;
  return Math.max(1, count);
}

// Spreads one measured segment over its words proportionally to syllable weight.
export function spreadSegment(segment) {
  const tokens = segment.text.match(/[^\s]+/g) ?? [];
  if (!tokens.length) return [];
  const weights = tokens.map((t) => syllableCount(t));
  const total = weights.reduce((a, b) => a + b, 0);
  const span = Math.max(0, segment.end - segment.start);
  let cursor = segment.start;
  return tokens.map((text, i) => {
    const share = (weights[i] / total) * span;
    const start = cursor;
    cursor += share;
    const end = i === tokens.length - 1 ? segment.end : cursor;
    return { text, start: Number(start.toFixed(3)), end: Number(end.toFixed(3)) };
  });
}

export function toWords(segments) {
  return segments
    .sort((a, b) => a.start - b.start)
    .flatMap(spreadSegment)
    .filter((w) => /[a-zà-ÿ0-9]/i.test(w.text))
    .map((w, i) => ({ id: `w${i}`, text: w.text, start: w.start, end: w.end }));
}

async function main() {
  const base = mistralApiBase();
  const headers = voxtralHeaders();
  const script = readFileSync(join(projectDir, "script.txt"), "utf8").replace(/\s+/g, " ").trim();
  mkdirSync(assetsDir, { recursive: true });

  const speech = await fetch(`${base}/v1/audio/speech`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: "voxtral-mini-tts-2603",
      input: script,
      voice_id: process.env.VOICE_ID ?? "fr_marie_curious",
      response_format: "mp3",
    }),
  });
  if (!speech.ok)
    throw new Error(`TTS HTTP ${speech.status}: ${(await speech.text()).slice(0, 300)}`);
  const payload = await speech.json();
  const audio = payload.audio_data ?? payload.audio;
  if (!audio) throw new Error("Voxtral response missing audio_data");
  const mp3 = Buffer.from(audio, "base64");
  const mp3Path = join(assetsDir, "voiceover.mp3");
  writeFileSync(mp3Path, mp3);
  console.log(`voiceover: ${mp3Path} (${mp3.length} bytes)`);

  const form = new FormData();
  form.append("model", "voxtral-mini-transcribe-3-1");
  form.append("file", new Blob([mp3], { type: "audio/mpeg" }), "voiceover.mp3");
  form.append("timestamp_granularities[]", "segment");
  form.append("language", "fr");
  const transcribed = await fetch(`${base}/v1/audio/transcriptions`, {
    method: "POST",
    body: form,
  });
  if (!transcribed.ok)
    throw new Error(
      `Transcription HTTP ${transcribed.status}: ${(await transcribed.text()).slice(0, 300)}`,
    );
  const transcript = await transcribed.json();
  const words = toWords(transcript.segments ?? []);
  if (!words.length) throw new Error("Transcription returned no timed segments");
  writeFileSync(join(assetsDir, "transcript.json"), JSON.stringify(words, null, 2));
  console.log(`transcript: ${words.length} words, last end ${words.at(-1).end}s`);
  console.log(`text: ${transcript.text}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
