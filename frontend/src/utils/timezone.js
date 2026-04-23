/**
 * Timezone utilities — all datetimes from API are UTC strings (suffix 'Z').
 * All datetime-local inputs produce local datetime strings (no TZ info).
 */

/** Returns e.g. "Asia/Calcutta" */
export const getUserTimezone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Ensure UTC string has Z suffix so JS Date parses as UTC */
const ensureZ = (str) => {
  if (!str) return null;
  const s = String(str);
  return s.endsWith('Z') ? s : s.replace(' ', 'T') + 'Z';
};

/**
 * Convert a datetime-local input string (local time, no TZ)
 * to a UTC ISO string for sending to the API.
 * e.g. "2026-04-01T10:00" (IST) → "2026-03-31T04:30:00.000Z"
 */
export const toUTC = (localStr) => {
  if (!localStr) return null;
  return new Date(localStr).toISOString();
};

/**
 * Convert UTC ISO string from API → value for datetime-local input
 * e.g. "2026-03-31T04:30:00Z" → "2026-04-01T10:00" (in IST)
 */
export const toLocalInput = (utcStr) => {
  if (!utcStr) return '';
  const d = new Date(ensureZ(utcStr));
  // Offset local date to produce YYYY-MM-DDTHH:MM
  const tzOffsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffsetMs).toISOString().slice(0, 16);
};

/**
 * Format UTC string to short time string in local TZ
 * e.g. "10:00 AM"
 */
export const formatTime = (utcStr) => {
  if (!utcStr) return '';
  return new Date(ensureZ(utcStr)).toLocaleTimeString('en-IN', {
    timeZone: getUserTimezone(),
    hour:     '2-digit',
    minute:   '2-digit',
    hour12:   true,
  });
};

/**
 * Format UTC string to date+time string in local TZ
 * e.g. "Mon, 01 Apr 2026, 10:00 AM"
 */
export const formatDateTime = (utcStr) => {
  if (!utcStr) return '';
  return new Date(ensureZ(utcStr)).toLocaleString('en-IN', {
    timeZone: getUserTimezone(),
    weekday:  'short',
    day:      '2-digit',
    month:    'short',
    year:     'numeric',
    hour:     '2-digit',
    minute:   '2-digit',
    hour12:   true,
  });
};

/**
 * Get local date string (YYYY-MM-DD) from UTC string in local TZ.
 * Used to place events in correct calendar cells.
 * e.g. UTC "2026-03-31T04:30Z" → IST "2026-03-31"
 */
export const getLocalDate = (utcStr) => {
  if (!utcStr) return '';
  return new Date(ensureZ(utcStr)).toLocaleDateString('en-CA', {
    timeZone: getUserTimezone(), // en-CA gives YYYY-MM-DD format
  });
};

/**
 * Build a datetime-local value for right now (in local TZ) + offset minutes
 */
export const nowLocalInput = (offsetMinutes = 0) => {
  const d = new Date(Date.now() + offsetMinutes * 60000);
  const tzOffsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffsetMs).toISOString().slice(0, 16);
};

/** Short timezone abbreviation shown in UI, e.g. "IST" */
export const tzAbbr = () => {
  const tz = getUserTimezone();
  try {
    const parts = new Intl.DateTimeFormat('en', { timeZoneName: 'short', timeZone: tz })
      .formatToParts(new Date());
    return parts.find(p => p.type === 'timeZoneName')?.value || tz;
  } catch {
    return tz;
  }
};
