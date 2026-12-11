export interface BusinessHoursStatus {
  isWithinBusinessHours: boolean;
  isNextDay: boolean;
  currentLocalTime: string; // HH:mm
  todayLocalDate: string;   // YYYY-MM-DD
  scheduledDate: string;    // YYYY-MM-DD
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number(v));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function getStoreTimeStatus(
  openTime: string,
  closeTime: string,
  offsetMinutes = 480,
  now: Date = new Date(),
): BusinessHoursStatus {
  const localMs = now.getTime() + offsetMinutes * 60_000;
  const local = new Date(localMs);

  const year = local.getUTCFullYear();
  const month = local.getUTCMonth() + 1;
  const day = local.getUTCDate();
  const hours = local.getUTCHours();
  const minutes = local.getUTCMinutes();

  const todayLocalDate = `${year}-${pad2(month)}-${pad2(day)}`;
  const currentLocalTime = `${pad2(hours)}:${pad2(minutes)}`;
  const nowMins = hours * 60 + minutes;
  const openMins = parseMinutes(openTime);
  const closeMins = parseMinutes(closeTime);

  const isWithinBusinessHours = nowMins >= openMins && nowMins < closeMins;
  const isNextDay = !isWithinBusinessHours;

  let scheduledDate = todayLocalDate;
  if (nowMins >= closeMins) {
    const tomorrow = new Date(localMs + 86_400_000);
    scheduledDate = `${tomorrow.getUTCFullYear()}-${pad2(tomorrow.getUTCMonth() + 1)}-${pad2(tomorrow.getUTCDate())}`;
  }

  return {
    isWithinBusinessHours,
    isNextDay,
    currentLocalTime,
    todayLocalDate,
    scheduledDate,
  };
}

export function nowIso(): string {
  return new Date().toISOString();
}
