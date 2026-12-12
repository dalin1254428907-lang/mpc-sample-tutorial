// Browser-only estimates. No model, network access, or source separation.
const FRAME = 0.01;
export const MAX_SECONDS = 90;
export const TYPES = ['kick', 'snare', 'hat', 'unknown'];
const mod = (n, m) => (n % m + m) % m;
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] || 0;
};

function findHits(channels, sampleRate) {
  const stride = Math.round(sampleRate * FRAME);
  const frames = Math.floor(channels[0].length / stride);
  const bands = Array.from({ length: frames }, () => [0, 0, 0]);
  const lowAlpha = 1 - Math.exp(-2 * Math.PI * 180 / sampleRate);
  const midAlpha = 1 - Math.exp(-2 * Math.PI * 2100 / sampleRate);
  for (const samples of channels) {
    let low = 0, middle = 0;
    for (let frame = 0; frame < frames; frame++) {
      let bass = 0, body = 0, air = 0;
      for (let j = frame * stride; j < (frame + 1) * stride; j++) {
        const x = samples[j];
        low += lowAlpha * (x - low);
        middle += midAlpha * (x - middle);
        bass += low * low;
        body += (middle - low) ** 2;
        air += (x - middle) ** 2;
      }
      bands[frame][0] += bass;
      bands[frame][1] += body;
      bands[frame][2] += air;
    }
  }
  const rms = bands.map(row => row.map(e => Math.sqrt(e / stride / channels.length)));
  const floors = [0, 1, 2].map(band => Math.max(0.002, (median(rms.map(row => row[band])) || 0) * 0.45));
  const flux = rms.map((row, i) => row.reduce((sum, e, k) => {
    const previous = i < 2 ? 0 : rms[i - 2][k];
    return sum + Math.max(0, Math.log1p(e / floors[k]) - Math.log1p(previous / floors[k]));
  }, 0));
  const base = median(flux);
  const excess = median(flux.map(value => Math.abs(value - base)));
  const threshold = Math.max(0.62, base + 4 * excess);
  const hits = [];
  const frameTime = stride / sampleRate;
  for (let i = 0; i < frames; i++) {
    if (flux[i] < threshold || flux[i] < (flux[i - 1] ?? 0)
        || flux[i] <= (flux[i + 1] ?? 0) || flux[i] < (flux[i + 2] ?? 0)) continue;
    const peakEnergy = [0, 1, 2].map(k => {
      const peak = Math.max(...rms.slice(i, i + 4).map(row => row[k]));
      const prior = rms.slice(Math.max(0, i - 6), Math.max(0, i - 2)).map(row => row[k]);
      return Math.max(0, peak - median(prior));
    });
    const [bass, body, air] = peakEnergy;
    const total = bass + body + air;
    if (total < 0.018) continue;
    let onset = i;
    while (onset > Math.max(0, i - 3) && flux[onset - 1] > flux[i] * 0.26) onset--;
    const absolute = Math.max(0, (onset + 0.5) * frameTime);
    // Broad overlapping spectra, claps, and mixed music can defeat these rules.
    let type = 'unknown';
    if (bass / total >= 0.59 && air / total < 0.2) type = 'kick';
    else if (air / total >= 0.63 && bass / total < 0.12) type = 'hat';
    else if (body / total >= 0.35 && bass / total < 0.43 && air / total < 0.62) type = 'snare';
    const hit = { time: absolute, type, weight: Math.min(6, flux[i]) };
    const previous = hits.at(-1);
    if (previous && absolute - previous.time < 0.043) {
      if (hit.weight > previous.weight) hits[hits.length - 1] = hit;
    } else hits.push(hit);
  }
  return hits;
}

function estimateTempo(hits, duration) {
  if (hits.length < 5 || duration < 2 || hits.at(-1).time - hits[0].time < 1.6) return null;
  const perSecond = 200;
  const profile = new Float32Array(Math.ceil(duration * perSecond) + 4);
  const accents = new Float32Array(profile.length);
  for (const hit of hits) {
    const i = Math.round(hit.time * perSecond);
    const weight = Math.sqrt(hit.weight);
    profile[i] += weight;
    accents[i] += (hit.type === 'kick' || hit.type === 'snare') ? weight : 0;
  }
  function correlation(track, lag) {
    let normA = 0, normB = 0, together = 0;
    for (let i = 0; i + lag < track.length; i++) {
      const a = track[i], b = track[i + lag];
      normA += a * a;
      normB += b * b;
      if (!a) continue;
      const j = i + lag;
      together += a * Math.max(b, 0.87 * (track[j - 1] || 0), 0.87 * (track[j + 1] || 0),
        0.55 * (track[j - 2] || 0), 0.55 * (track[j + 2] || 0),
        0.3 * (track[j - 3] || 0), 0.3 * (track[j + 3] || 0));
    }
    return normA && normB ? Math.min(1, together / Math.sqrt(normA * normB)) : 0;
  }
  const candidates = [];
  for (let lag = Math.ceil(60 * perSecond / 195); lag <= Math.floor(60 * perSecond / 55); lag++) {
    const bpm = 60 * perSecond / lag;
    // A full four-beat repetition helps when syncopation or triplet rolls obscure single beats.
    const pulse = 0.44 * correlation(profile, lag) + 0.20 * correlation(profile, lag * 2)
      + 0.11 * correlation(profile, lag * 3) + 0.25 * correlation(profile, lag * 4);
    const accent = 0.48 * correlation(accents, lag) + 0.52 * correlation(accents, lag * 2);
    // Very light preference for a common playback-speed range when scores tie.
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 108) / 0.45) ** 2);
    candidates.push({ bpm, score: pulse * 0.83 + accent * 0.17 + prior * 0.05, pulse });
  }
  const best = candidates.sort((a, b) => b.score - a.score)[0];
  if (best.pulse < 0.22) return null;
  const alt = [best.bpm / 2, best.bpm * 2].filter(value => value >= 35 && value <= 260)
    .map(value => Math.round(value * 10) / 10);
  return { bpm: Math.round(best.bpm * 10) / 10, alternatives: alt, weak: best.pulse < 0.43 };
}

export function guessStart(hits, bpm, duration) {
  if (!hits.length || !bpm) return 0;
  const step = 15 / bpm, bar = step * 16;
  const first = hits[0].time;
  const hitsToCheck = hits.filter(hit => hit.time < first + bar * 8);
  const candidates = [];
  for (const seed of hitsToCheck.filter(hit => hit.time < first + bar)) {
    for (const rotation of [0, 4, 8, 12]) {
      let start = seed.time - rotation * step;
      while (start < -0.015) start += bar;
      start = Math.max(0, start);
      if (start >= duration) continue;
      let score = 0;
      for (const hit of hitsToCheck) {
        const index = (hit.time - start) / step;
        const rounded = Math.round(index);
        const stepNo = mod(rounded, 16);
        const fit = 1 - 2 * Math.abs(index - rounded);
        score += fit * (hit.type === 'kick' ? (stepNo === 0 ? 1.6 : 0.6)
          : hit.type === 'snare' ? (stepNo === 4 || stepNo === 12 ? 1.6 : 0.35) : 0.36);
      }
      candidates.push({ start, score: score - 0.85 * Math.abs(start - first) / bar });
    }
  }
  return candidates.sort((a, b) => b.score - a.score)[0]?.start ?? first;
}

export function analyze(channels, sampleRate) {
  if (!channels.length || !Number.isFinite(sampleRate) || sampleRate < 1000)
    throw new Error('Invalid decoded audio');
  const duration = channels[0].length / sampleRate;
  const hits = findHits(channels, sampleRate);
  const tempo = estimateTempo(hits, duration);
  return { duration, hits, tempo, start: tempo ? guessStart(hits, tempo.bpm, duration) : 0 };
}

export function getBar(hits, bpm, start, number) {
  const step = 15 / bpm;
  const begin = start + number * 16 * step;
  const rows = Object.fromEntries(TYPES.map(type => [type, Array.from({ length: 16 }, () => [])]));
  const matched = [];
  let close = 0;
  for (const [id, hit] of hits.entries()) {
    const position = (hit.time - begin) / step;
    const cell = Math.round(position);
    if (cell < 0 || cell >= 16) continue;
    if (Math.abs(position - cell) <= 0.25) close++;
    rows[hit.type][cell].push(hit);
    matched.push({ id, cell, hit });
  }
  return { rows, begin, matched, close };
}
