// Calendar arithmetic uses UTC so a recap has the same frames on every machine.
export const DAY_MS = 86_400_000;

export function monthStart(year, monthIndex) {
  const date = new Date(0);
  date.setUTCFullYear(year, monthIndex, 1);
  return date.getTime();
}

export function daysInMonth(year, month) {
  return (monthStart(year, month) - monthStart(year, month - 1)) / DAY_MS;
}

export function timestampToVideoTime(timestamp, year, duration = 24) {
  const ms = new Date(timestamp).getTime();
  if (!Number.isFinite(ms)) throw new RangeError('Invalid calendar timestamp');
  if (ms <= monthStart(year, 0)) return 0;
  if (ms >= monthStart(year + 1, 0)) return duration;
  const month = new Date(ms).getUTCMonth();
  const fraction = (ms - monthStart(year, month)) / (daysInMonth(year, month + 1) * DAY_MS);
  return ((month + fraction) * duration) / 12;
}

export function videoTimeToTimestamp(seconds, year, duration = 24) {
  if (!Number.isFinite(seconds) || !(duration > 0)) throw new RangeError('Invalid recap time');
  if (seconds <= 0) return monthStart(year, 0);
  if (seconds >= duration) return monthStart(year + 1, 0);
  const position = (seconds * 12) / duration;
  const month = Math.min(11, Math.floor(position));
  const monthLength = daysInMonth(year, month + 1) * DAY_MS;
  return (
    monthStart(year, month) + Math.min(monthLength - 1, Math.round((position - month) * monthLength))
  );
}

export function frameTimestamp(frameIndex, { year, duration = 24, fps = 60, clock, calendarDuration }) {
  if (clock?.length) {
    let lo = 0,
      hi = clock.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (clock[mid].to <= frameIndex) lo = mid + 1;
      else hi = mid;
    }
    const { from, to, start, end, offset } = clock[lo];
    if (frameIndex >= to) return end - 1;
    if (offset != null)
      return Math.min(
        end - 1,
        Math.max(start, videoTimeToTimestamp((frameIndex - offset) / fps, year, calendarDuration)),
      );
    const fraction = Math.max(0, (frameIndex - from) / (to - from));
    return Math.min(end - 1, start + Math.round(fraction * (end - start)));
  }
  // The outro displays Dec 31 even though the exclusive clock endpoint is Jan 1.
  return Math.min(monthStart(year + 1, 0) - 1, videoTimeToTimestamp(frameIndex / fps, year, duration));
}
