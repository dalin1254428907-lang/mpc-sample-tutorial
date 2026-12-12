import { analyze } from './analyzer.mjs';

self.addEventListener('message', ({ data: { channels, sampleRate } }) => {
  try {
    self.postMessage({ analysis: analyze(channels, sampleRate) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
});
