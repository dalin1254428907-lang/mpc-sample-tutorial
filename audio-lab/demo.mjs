// Original synthesized example, with no samples from any third party.
export const DEMO_BPM = 96;
export function demoBuffer(sampleRate = 22050, bpm = DEMO_BPM) {
  const beat = 60 / bpm;
  const audio = new Float32Array(Math.round(sampleRate * (beat * 16 + 0.25)));
  let seed = 120326;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  function add(start, length, sampleAt) {
    const offset = Math.round((start + 0.1) * sampleRate);
    let previous = 0;
    for (let i = 0; i < length * sampleRate; i++) {
      const value = noise();
      audio[offset + i] += sampleAt(i / sampleRate, value, previous);
      previous = value;
    }
  }
  for (let i = 0; i < 16; i++) {
    if (i % 4 === 0 || i % 4 === 2) {
      add(i * beat, 0.18, t => 0.67 * Math.sin(2 * Math.PI * (56 * t + 1.35 * (1 - Math.exp(-38 * t)))) * Math.exp(-30 * t));
    } else {
      add(i * beat, 0.13, (t, n) => Math.exp(-40 * t) * (0.28 * n + 0.42 * Math.sin(2 * Math.PI * 480 * t)));
    }
    add((i + 0.5) * beat, 0.05, (t, n, last) => 0.27 * (n - last) * Math.exp(-103 * t));
  }
  return audio;
}

export function demoWav(sampleRate = 22050) {
  const pcm = demoBuffer(sampleRate);
  const bytes = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(bytes);
  const tag = (index, value) => [...value].forEach((char, i) => view.setUint8(index + i, char.charCodeAt(0)));
  tag(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); tag(8, 'WAVE');
  tag(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); tag(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  pcm.forEach((value, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, value)) * 32767, true));
  return new Blob([bytes], { type: 'audio/wav' });
}
