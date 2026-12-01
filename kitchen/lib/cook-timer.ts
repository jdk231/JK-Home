export type StepTimerSuggestion = {
  seconds: number;
  label: string;
  rangeLabel?: string;
};

export type CookTimerState = {
  remainingSec: number;
  running: boolean;
  endsAt: number | null;
};

const MAX_TIMER_SECONDS = 24 * 3600;

const UNICODE_FRACTIONS: Record<string, number> = {
  "¼": 0.25,
  "½": 0.5,
  "¾": 0.75,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
};

function parseAmount(raw: string): number {
  const s = raw.trim();
  if (s in UNICODE_FRACTIONS) return UNICODE_FRACTIONS[s];
  const mixedUnicode = /^(\d+)\s*([¼½¾⅓⅔])$/.exec(s);
  if (mixedUnicode) return Number(mixedUnicode[1]) + UNICODE_FRACTIONS[mixedUnicode[2]];
  const mixedSlash = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s);
  if (mixedSlash) {
    const denom = Number(mixedSlash[3]);
    return denom > 0 ? Number(mixedSlash[1]) + Number(mixedSlash[2]) / denom : NaN;
  }
  const simpleSlash = /^(\d+)\/(\d+)$/.exec(s);
  if (simpleSlash) {
    const denom = Number(simpleSlash[2]);
    return denom > 0 ? Number(simpleSlash[1]) / denom : NaN;
  }
  return Number(s);
}

export function formatDurationLabel(totalSeconds: number): string {
  const sec = Math.max(1, Math.round(totalSeconds));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} hr`);
  if (minutes > 0) parts.push(`${minutes} min`);
  if (seconds > 0 && hours === 0) parts.push(`${seconds} sec`);
  return parts.join(" ") || "1 sec";
}

export function formatTimer(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

export function remainingSeconds(timer: CookTimerState, nowMs = Date.now()): number {
  if (!timer.running || timer.endsAt === null) return Math.max(0, Math.ceil(timer.remainingSec));
  return Math.max(0, Math.ceil((timer.endsAt - nowMs) / 1000));
}

const BOUNDARY = "(?:^|[^A-Za-z0-9.])";
const AMOUNT = "(?:\\d+\\s+\\d+\\/\\d+|\\d+\\s*[¼½¾⅓⅔]|\\d+\\/\\d+|[¼½¾⅓⅔]|\\d+(?:\\.\\d+)?)";
const HR_UNIT = "(?:hours?|hrs?\\.?)";
const MIN_UNIT = "(?:minutes?|mins?\\.?)";
const SEC_UNIT = "(?:seconds?|secs?\\.?)";
const RANGE_SEP = "(?:\\s*(?:[-–—]|to)\\s*)";

// Match compound hours+minutes first, then single/range hours, minutes, or seconds.
const TIMER_RE = new RegExp(
  `${BOUNDARY}(?:(${AMOUNT})\\s*(?:${HR_UNIT}|h)(?:\\s*(?:and|,)?\\s*(${AMOUNT})\\s*(?:${MIN_UNIT}|m))(?![A-Za-z])` +
    `|(${AMOUNT})(?:${RANGE_SEP}(${AMOUNT}))?\\s*(${HR_UNIT}|${MIN_UNIT}|${SEC_UNIT})(?![A-Za-z]))`,
  "gi",
);

function unitMultiplier(unit: string): { mult: number; short: string } {
  const u = unit.toLowerCase();
  if (u.startsWith("h")) return { mult: 3600, short: "hr" };
  if (u.startsWith("m")) return { mult: 60, short: "min" };
  return { mult: 1, short: "sec" };
}

export function parseStepTimers(text: string): StepTimerSuggestion[] {
  if (!text) return [];
  const results: StepTimerSuggestion[] = [];
  const seen = new Set<string>();
  TIMER_RE.lastIndex = 0;

  for (const match of text.matchAll(TIMER_RE)) {
    let seconds = 0;
    let rangeLabel: string | undefined;

    if (match[1] && match[2]) {
      const hours = parseAmount(match[1]);
      const mins = parseAmount(match[2]);
      if (!Number.isFinite(hours) || !Number.isFinite(mins)) continue;
      seconds = Math.round(hours * 3600 + mins * 60);
    } else if (match[3] && match[5]) {
      const low = parseAmount(match[3]);
      const high = match[4] ? parseAmount(match[4]) : NaN;
      if (!Number.isFinite(low) || low <= 0) continue;
      const { mult, short } = unitMultiplier(match[5]);
      seconds = Math.round(low * mult);
      if (Number.isFinite(high) && high > low) {
        rangeLabel = `${match[3].trim()}–${match[4].trim()} ${short}`;
      }
    }

    if (seconds < 1 || seconds > MAX_TIMER_SECONDS) continue;
    const label = formatDurationLabel(seconds);
    const dedupeKey = `${seconds}:${rangeLabel || ""}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    results.push(rangeLabel ? { seconds, label, rangeLabel } : { seconds, label });
  }

  return results;
}
