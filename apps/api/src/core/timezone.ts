/**
 * Returns local calendar date (YYYY-MM-DD) for an instant in an IANA timezone.
 */
export function getLocalDateString(ianaTimezone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ianaTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

function getTimeZoneOffsetMs(date: Date, ianaTimezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ianaTimezone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);

  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = Number(p.value);
    }
  }
  const hour = map.hour === 24 ? 0 : (map.hour ?? 0);
  const asUtc = Date.UTC(
    map.year ?? 1970,
    (map.month ?? 1) - 1,
    map.day ?? 1,
    hour,
    map.minute ?? 0,
    map.second ?? 0,
  );
  return asUtc - date.getTime();
}

/**
 * Computes the next future UTC Date matching localHHmm ("HH:MM") in ianaTimezone.
 */
export function computeNextScheduledUtc(
  localHHmm: string,
  ianaTimezone: string,
  now: Date = new Date(),
): Date {
  const [hhStr, mmStr] = localHHmm.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);

  const buildForLocalDate = (baseUtc: Date): Date => {
    const localDate = getLocalDateString(ianaTimezone, baseUtc);
    const [y, m, d] = localDate.split('-').map(Number);
    const naiveUtcMs = Date.UTC(y!, m! - 1, d!, hh, mm, 0, 0);
    // Two-pass offset refinement handles DST transitions cleanly
    const offset1 = getTimeZoneOffsetMs(new Date(naiveUtcMs), ianaTimezone);
    const candidate1 = new Date(naiveUtcMs - offset1);
    const offset2 = getTimeZoneOffsetMs(candidate1, ianaTimezone);
    return new Date(naiveUtcMs - offset2);
  };

  const todayCandidate = buildForLocalDate(now);
  if (todayCandidate.getTime() > now.getTime()) {
    return todayCandidate;
  }
  const tomorrowProbe = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return buildForLocalDate(tomorrowProbe);
}
