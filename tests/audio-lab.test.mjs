import assert from 'node:assert/strict';
import test from 'node:test';
import { analyze, getBar, guessStart } from '../audio-lab/analyzer.mjs';
import { demoBuffer } from '../audio-lab/demo.mjs';

for (const bpm of [72, 96, 120, 172]) {
  test(`recovers a synthetic ${bpm} BPM drum loop, including half/double ambiguity`, () => {
    const rate = 22050;
    const result = analyze([demoBuffer(rate, bpm)], rate);
    assert.ok(result.tempo, 'tempo was detected');
    const readings = [result.tempo.bpm, ...result.tempo.alternatives];
    assert.ok(readings.some(reading => Math.abs(reading - bpm) < 1.7), readings.join(', '));
  });
}

for (const rate of [22050, 44100]) {
  test(`maps the demo to four beats at ${rate} Hz and updates class assignments`, () => {
    const result = analyze([demoBuffer(rate)], rate);
    assert.ok(Math.abs(result.tempo.bpm - 96) <= 1);
    assert.ok(Math.abs(result.start - 0.1) < 0.02);
    const bar = getBar(result.hits, 96, result.start, 0);
    assert.deepEqual(bar.matched.map(event => [event.hit.type, event.cell]), [
      ['kick', 0], ['hat', 2], ['snare', 4], ['hat', 6],
      ['kick', 8], ['hat', 10], ['snare', 12], ['hat', 14],
    ]);
    result.hits[bar.matched[0].id].type = 'unknown';
    const revised = getBar(result.hits, 96, result.start, 0);
    assert.equal(revised.rows.kick[0].length, 0);
    assert.equal(revised.rows.unknown[0].length, 1);
  });
}

test('silence never invents a tempo or drum hits', () => {
  const rate = 22050;
  const result = analyze([new Float32Array(rate * 4)], rate);
  assert.equal(result.tempo, null);
  assert.deepEqual(result.hits, []);
  assert.equal(guessStart([], 96, 4), 0);
});

test('one isolated tone does not invent a steady tempo', () => {
  const rate = 22050;
  const samples = new Float32Array(rate * 5);
  for (let i = rate; i < rate * 1.3; i++) {
    samples[i] = Math.sin(i * 440 * 2 * Math.PI / rate) * 0.5;
  }
  const result = analyze([samples], rate);
  assert.equal(result.tempo, null);
  assert.ok(result.hits.length < 5);
});

test('stereo in opposite phases does not cancel out the hits', () => {
  const rate = 22050;
  const left = demoBuffer(rate);
  const right = left.map(x => -x);
  assert.ok(Math.abs(analyze([left, right], rate).tempo.bpm - 96) <= 1);
});
