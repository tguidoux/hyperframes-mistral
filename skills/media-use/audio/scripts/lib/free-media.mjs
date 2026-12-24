// free-media.mjs — search & download royalty-free music and sound effects
// from open-source / Creative-Commons catalogs. No API key required.
//
// Sources for music (BGM):
//   - Pixabay (https://pixabay.com/sound-effects/search/ — music section)
//   - FreeSound (https://freesound.org/ — CC-licensed SFX + music)
//   - Incompetech (https://incompetech.com/music/royalty-free/music.html)
//   - Audionautix (https://audionautix.com/)
//
// Sources for SFX:
//   - Pixabay sound effects
//   - FreeSound (CC-licensed)
//
// Each source has a different access pattern:
//   - Pixabay: public JSON API at https://pixabay.com/api/audio/ (needs free
//     API key, but we fall back to page scraping if no key is set)
//   - FreeSound: REST API at https://freesound.org/apiv2/ (needs free API key,
//     but we fall back to page scraping if no key is set)
//   - Incompetech / Audionautix / others: direct download URLs, no API
//
// When no API key is available, we use a lightweight HTML scrape of the search
// results page to find direct download links. This is best-effort and may
// break if the site changes its markup; the bundled library and local
// generation remain as fallbacks.
//
// All functions return null on failure (never throw) so callers can degrade
// gracefully.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fetchMedia } from "../../../scripts/lib/media-fetch.mjs";

// ── Pixabay ────────────────────────────────────────────────────────────────────
// Pixabay has a free API for audio: https://pixabay.com/api/docs/#search-audio
// Requires a free API key. Without one, we scrape the search page.
async function searchPixabay(query, type, { limit = 5 } = {}) {
  const apiKey = process.env.PIXABAY_API_KEY;
  if (apiKey) {
    // Official API path
    const params = new URLSearchParams({
      key: apiKey,
      q: query,
      per_page: String(limit),
      type: type === "music" ? "music" : "sound_effect",
    });
    const url = `https://pixabay.com/api/audio/?${params.toString()}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const payload = await res.json();
    const hits = Array.isArray(payload.hits) ? payload.hits : [];
    return hits.slice(0, limit).map((h) => ({
      name: h.tags || h.user || "unknown",
      audio_url: h.audio || h.previewURL,
      duration: typeof h.duration === "number" ? h.duration : null,
      source: "pixabay",
      score: 0.8,
    }));
  }
  // Fallback: scrape the search results page for audio src URLs
  const searchUrl = `https://pixabay.com/sound-effects/search/${encodeURIComponent(query)}/`;
  const res = await fetch(searchUrl, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; HyperFrames/1.0)" },
  });
  if (!res.ok) return [];
  const html = await res.text();
  // Pixabay embeds audio preview URLs in data attributes or <audio> tags
  const audioUrls = [];
  const audioRegex = /(?:src|data-src|data-preview)\s*=\s*["']([^"']+\.mp3[^"']*)["']/g;
  let match;
  while ((match = audioRegex.exec(html)) !== null && audioUrls.length < limit) {
    audioUrls.push({
      name: query,
      audio_url: match[1],
      duration: null,
      source: "pixabay",
      score: 0.6,
    });
  }
  return audioUrls;
}

// ── FreeSound ──────────────────────────────────────────────────────────────────
// FreeSound API v2: https://freesound.org/docs/api/
// Requires a free API key. Without one, we scrape the search page.
async function searchFreesound(query, type, { limit = 5 } = {}) {
  const apiKey = process.env.FREESOUND_API_KEY;
  if (apiKey) {
    const params = new URLSearchParams({
      token: apiKey,
      query: query,
      page_size: String(limit),
      fields: "id,name,duration,previews",
    });
    const url = `https://freesound.org/apiv2/search/text/?${params.toString()}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const payload = await res.json();
    const results = Array.isArray(payload.results) ? payload.results : [];
    return results.slice(0, limit).map((r) => ({
      name: r.name,
      audio_url: r.previews?.["preview-lq-mp3"] || r.previews?.["preview-hq-mp3"],
      duration: typeof r.duration === "number" ? r.duration : null,
      source: "freesound",
      score: 0.7,
    }));
  }
  // Fallback: scrape the search results page
  const searchUrl = `https://freesound.org/search/?q=${encodeURIComponent(query)}&f=license:"Creative+Commons"+duration:[0+TO+30]`;
  const res = await fetch(searchUrl, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; HyperFrames/1.0)" },
  });
  if (!res.ok) return [];
  const html = await res.text();
  const results = [];
  // FreeSound embeds preview URLs in data attributes
  const audioRegex = /data-preview-url=["']([^"']+)["']/g;
  let match;
  while ((match = audioRegex.exec(html)) !== null && results.length < limit) {
    results.push({
      name: query,
      audio_url: match[1],
      duration: null,
      source: "freesound",
      score: 0.5,
    });
  }
  return results;
}

// ── Incompetech (Kevin MacLeod) ────────────────────────────────────────────────
// No API; direct download links are on the site. We scrape the search page.
async function searchIncompetech(query, { limit = 5 } = {}) {
  const searchUrl = `https://incompetech.com/music/royalty-free/music.html?genre=&feel=${encodeURIComponent(query)}`;
  const res = await fetch(searchUrl, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; HyperFrames/1.0)" },
  });
  if (!res.ok) return [];
  const html = await res.text();
  const results = [];
  // Incompetech has direct mp3 links
  const audioRegex = /href=["']([^"']+\.mp3[^"']*)["']/g;
  let match;
  while ((match = audioRegex.exec(html)) !== null && results.length < limit) {
    const url = match[1].startsWith("http") ? match[1] : `https://incompetech.com${match[1]}`;
    results.push({
      name: query,
      audio_url: url,
      duration: null,
      source: "incompetech",
      score: 0.6,
    });
  }
  return results;
}

// ── Public search dispatcher ───────────────────────────────────────────────────
// type = "music" | "sound_effects". Tries each source in order, returns the
// first non-empty set of results. All sources are free / CC-licensed.
export async function searchFreeMedia(query, type, { limit = 5 } = {}) {
  const sources =
    type === "music"
      ? [searchPixabay, searchFreesound, searchIncompetech]
      : [searchPixabay, searchFreesound];

  for (const source of sources) {
    try {
      const results = await source(query, type, { limit });
      if (results.length) return results;
    } catch {
      // Source failed; try the next one
    }
  }
  return [];
}

// Download a URL to destPath; returns byte length. fetchMedia validates every
// redirect target against the public-host policy (scraped URLs are untrusted).
export async function downloadTo(url, destPath) {
  const res = await fetchMedia(url);
  if (!res.ok) throw new Error(`download HTTP ${res.status}: ${String(url).slice(0, 80)}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  mkdirSync(dirname(destPath), { recursive: true });
  writeFileSync(destPath, bytes);
  return bytes.length;
}
