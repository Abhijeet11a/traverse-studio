import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export function canShareFilm(file) {
  return (
    Capacitor.isNativePlatform() || Boolean(navigator.share && navigator.canShare?.({ files: [file] }))
  );
}

export async function shareFilm(file) {
  if (!Capacitor.isNativePlatform()) return navigator.share({ files: [file] });
  // Keep bridge payloads small even for a long 60 fps film.
  const path = 'films/traverse-latest.mp4';
  const sliceSize = 384 * 1024;
  for (let offset = 0; offset < file.size; offset += sliceSize) {
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file.slice(offset, offset + sliceSize));
    });
    const args = { path, directory: Directory.Cache, data };
    if (offset === 0) await Filesystem.writeFile({ ...args, recursive: true });
    else await Filesystem.appendFile(args);
  }
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
  await Share.share({ files: [uri], dialogTitle: 'Share your travel film' });
}
export const nativeApp = Capacitor.isNativePlatform();
