import { parseTimeline } from '../core/timelineParser.js';

/** Pass a File/Blob or pasted text. The import's large indexes are released on completion. */
export async function parseTimelineInWorker(input, options) {
  if (typeof Worker === 'undefined') {
    return parseTimeline(typeof input === 'string' ? input : await input.text(), options);
  }
  const worker = new Worker(new URL('./timelineWorker.js', import.meta.url), {
    type: 'module',
  });
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) =>
        data.error ? reject(new Error(data.error)) : resolve(data.stays);
      worker.onerror = (event) =>
        reject(new Error(event.message || 'The import worker could not read this timeline.'));
      worker.postMessage({
        input,
        options: {
          ...options,
          catalogUrl: new URL('data/landmarks.bin', document.baseURI).href,
          cityDataUrl: new URL('data/cities1000.tsv', document.baseURI).href,
        },
      });
    });
  } finally {
    worker.terminate();
  }
}
