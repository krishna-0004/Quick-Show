/**
 * Combines a stored schedule date and "HH:mm" time string into a Date.
 * When SHOW_TIMEZONE_OFFSET_MINUTES is set (e.g. 330 for IST), converts
 * wall-clock theater time accurately regardless of server UTC timezone.
 */
export function combineShowDateTime(dateInput, timeStr) {
  if (!dateInput || !timeStr) return null;
  const [hours, minutes] = timeStr.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;

  const base = new Date(dateInput);
  if (Number.isNaN(base.getTime())) return null;

  const offsetRaw = process.env.SHOW_TIMEZONE_OFFSET_MINUTES;
  if (offsetRaw !== undefined && offsetRaw !== "") {
    const offsetMinutes = Number(offsetRaw);
    if (Number.isFinite(offsetMinutes)) {
      const utcMs = Date.UTC(
        base.getUTCFullYear(),
        base.getUTCMonth(),
        base.getUTCDate(),
        hours,
        minutes,
        0,
        0
      );
      return new Date(utcMs - offsetMinutes * 60 * 1000);
    }
  }

  const localShow = new Date(base);
  localShow.setHours(hours, minutes, 0, 0);
  return localShow;
}
