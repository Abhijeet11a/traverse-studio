import { parseTimeline } from '../core/timelineParser.js';

self.onmessage = async ({ data }) => {
  try {
    const text = typeof data.input === 'string' ? data.input : await data.input.text();
    self.postMessage({ stays: await parseTimeline(text, data.options) });
  } catch (error) {
    self.postMessage({ error: error.message || 'The timeline could not be imported.' });
  }
};
