import { createNativeWriter, encodeFrames } from './encodeFrames.js';
import { VIDEO_WIDTH, VIDEO_HEIGHT } from './exportSettings.js';

// Document fonts are not inherited by dedicated workers.
async function loadFont(name) {
  const face = new FontFace(name, 'url(/fonts/' + name.toLowerCase() + '.woff2)', {
    weight: '400 800',
  });
  self.fonts.add(await face.load());
}

self.onmessage = async ({ data: { stays, timing, map } }) => {
  let started = false;
  try {
    if (timing.style === 'voyage') await Promise.all(['Newsreader', 'Geist'].map(loadFont));
    const canvas = new OffscreenCanvas(VIDEO_WIDTH, VIDEO_HEIGHT);
    const writer = await createNativeWriter(timing);
    if (!writer) throw new Error('Native encoder unavailable.');
    started = true;
    const blob = await encodeFrames(canvas, stays, timing, map, writer, {
      onProgress: (progress) => self.postMessage({ progress }),
      onStage: (stage) => self.postMessage({ stage }),
    });
    self.postMessage({ blob });
  } catch {
    self.postMessage({ failed: true, started });
  } finally {
    (map.earth??map.relief).close();
  }
};
