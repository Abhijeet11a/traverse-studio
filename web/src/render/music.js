let context, playing;
export let activeMusic = null;
export function setMusic(value) {
  activeMusic = value;
}
export function stopMusic() {
  playing?.stop();
  playing = null;
}
export async function decodeMusic(file) {
  if (!file) return null;
  if (file.size > 64 * 1024 * 1024) throw new Error('Use a soundtrack smaller than 64 MB.');
  const support = await globalThis.AudioEncoder?.isConfigSupported({
    codec: 'mp4a.40.2',
    sampleRate: 48000,
    numberOfChannels: 2,
    bitrate: 128000,
  });
  if (!support?.supported)
    throw new Error('This device cannot encode AAC. Choose a browser with AAC encoding to add music.');
  context ??= new AudioContext();
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  return { buffer, name: file.name };
}
function schedule(ctx, music, settings, offset) {
  const source = ctx.createBufferSource(),
    gain = ctx.createGain();
  source.buffer = music.buffer;
  source.loop = true;
  source.connect(gain).connect(ctx.destination);
  const duration = settings.duration + settings.outro - offset;
  const now = ctx.currentTime;
  const volume = (settings.volume ?? 70) / 100;
  gain.gain.setValueAtTime(volume * Math.min(1, duration / 0.5), now);
  gain.gain.setValueAtTime(volume * Math.min(1, duration / 0.5), now + Math.max(0, duration - 0.5));
  gain.gain.linearRampToValueAtTime(0, now + duration);
  source.start(now, ((settings.musicStart || 0) + offset) % music.buffer.duration, duration);
  return source;
}
export function playMusic(settings, offset, music = activeMusic) {
  stopMusic();
  if (!music) return;
  context.resume();
  playing = schedule(context, music, settings, offset);
}
export async function addSoundtrack(blob, settings, signal, music = activeMusic) {
  if (!music) return blob;
  const {
    Input,
    BlobSource,
    MP4,
    Output,
    BufferTarget,
    Mp4OutputFormat,
    EncodedVideoPacketSource,
    AudioBufferSource,
    EncodedPacketSink,
  } = await import('mediabunny');
  const ctx = new OfflineAudioContext(
    2,
    Math.round((settings.duration + settings.outro) * 48000),
    48000,
  );
  schedule(ctx, music, settings, 0);
  const audio = await ctx.startRendering();
  signal?.throwIfAborted();
  const input = new Input({ source: new BlobSource(blob), formats: [MP4] });
  const output = new Output({
    target: new BufferTarget(),
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
  });
  try {
    const track = await input.getPrimaryVideoTrack();
    const video = new EncodedVideoPacketSource(await track.getCodec());
    const sound = new AudioBufferSource({ codec: 'aac', bitrate: 128000 });
    output.addVideoTrack(video);
    output.addAudioTrack(sound);
    await output.start();
    const decoderConfig = await track.getDecoderConfig();
    async function copyVideo() {
      let first = true;
      for await (const packet of new EncodedPacketSink(track).packets()) {
        signal?.throwIfAborted();
        await video.add(packet, first ? { decoderConfig } : undefined);
        first = false;
      }
      video.close();
    }
    await Promise.all([copyVideo(), sound.add(audio).then(() => sound.close())]);
    signal?.throwIfAborted();
    await output.finalize();
    return new Blob([output.target.buffer], { type: 'video/mp4' });
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally {
    input.dispose();
  }
}
