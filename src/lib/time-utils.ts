/** A time of day, as the picker works on it internally. */
export interface TimeValue {
  /** 0 – 23 */
  hours: number;
  /** 0 – 59 */
  minutes: number;
}

/** How the hours are counted: 12 with AM/PM, or 24. */
export type TimePickerFormat = '12h' | '24h';

/**
 * The ways of picking a time defined by Material Design 3: the clock `dial`, the keyboard `input`,
 * and the `scroll` fields of M3 Expressive.
 */
export type TimePickerMode = 'dial' | 'input' | 'scroll';

/** Look of the picker: the original Material Design 3 one, or M3 Expressive. */
export type TimePickerVariant = 'baseline' | 'expressive';

/** Layout of the picker: hours above the dial, or beside it. */
export type TimePickerOrientation = 'vertical' | 'horizontal';

/** Which value the dial is choosing. */
export type TimePickerView = 'hours' | 'minutes';

/** Where the popup puts its actions: at the `bottom`, at the `top`, or `near` the field (top below it, bottom above it). */
export type TimePickerActionsPosition = 'bottom' | 'top' | 'near';

export type TimePeriod = 'am' | 'pm';

/** Labels of the two periods of the day. */
export interface PeriodLabels {
  am: string;
  pm: string;
}

export const MINUTES_PER_DAY = 24 * 60;

export function toMinutes(time: TimeValue): number {
  return time.hours * 60 + time.minutes;
}

export function fromMinutes(total: number): TimeValue {
  const t = ((Math.round(total) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return { hours: Math.floor(t / 60), minutes: t % 60 };
}

export function sameTime(a: TimeValue | null, b: TimeValue | null): boolean {
  return !!a && !!b ? a.hours === b.hours && a.minutes === b.minutes : a === b;
}

export function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

export function periodOf(hours: number): TimePeriod {
  return hours >= 12 ? 'pm' : 'am';
}

/** Hour as shown on a 12-hour clock: 1 – 12. */
export function to12h(hours: number): number {
  const h = hours % 12;
  return h === 0 ? 12 : h;
}

/** 24-hour value of an hour of a 12-hour clock in a period. */
export function from12h(hour12: number, period: TimePeriod): number {
  const h = hour12 % 12;
  return period === 'pm' ? h + 12 : h;
}

/**
 * Converts an interval to a minute step, accepting the same forms as `mat-timepicker`:
 * a number of seconds, or a string such as `15m`, `1h30m`, `90 min` or `0.5h`.
 * Anything under one minute, or invalid, gives 1.
 */
export function parseInterval(value: number | string | null | undefined): number {
  let seconds: number | null = null;
  if (typeof value === 'number') {
    seconds = value;
  } else if (typeof value === 'string' && value.trim()) {
    const text = value.trim().toLowerCase();
    if (/^\d+(\.\d+)?$/.test(text)) {
      seconds = parseFloat(text);
    } else {
      const re = /(\d+(?:\.\d+)?)\s*(h|hours?|m|min|minutes?|s|sec|seconds?)/g;
      let total = 0;
      let matched = false;
      let match: RegExpExecArray | null;
      while ((match = re.exec(text))) {
        matched = true;
        const amount = parseFloat(match[1]);
        const unit = match[2][0];
        total += unit === 'h' ? amount * 3600 : unit === 'm' ? amount * 60 : amount;
      }
      seconds = matched ? total : null;
    }
  }
  if (seconds === null || !isFinite(seconds)) {
    return 1;
  }
  return Math.min(MINUTES_PER_DAY, Math.max(1, Math.round(seconds / 60)));
}

/** The hour cycle a locale uses by default. */
export function localeFormat(locale: string | undefined): TimePickerFormat {
  try {
    const options = new Intl.DateTimeFormat(locale || undefined, { hour: 'numeric' }).resolvedOptions();
    const cycle = options.hourCycle;
    if (cycle) {
      return cycle === 'h11' || cycle === 'h12' ? '12h' : '24h';
    }
    return options.hour12 ? '12h' : '24h';
  } catch {
    return '24h';
  }
}

/** AM / PM as the locale writes them. */
export function localePeriodLabels(locale: string | undefined): PeriodLabels {
  const read = (hour: number): string | null => {
    try {
      const parts = new Intl.DateTimeFormat(locale || undefined, { hour: 'numeric', hourCycle: 'h12' })
        .formatToParts(new Date(2000, 0, 1, hour));
      return parts.find(p => p.type === 'dayPeriod')?.value ?? null;
    } catch {
      return null;
    }
  };
  return { am: read(9) ?? 'AM', pm: read(15) ?? 'PM' };
}

/** Writes a time the way the input shows it: `14:05`, or `2:05 PM`. */
export function formatTime(time: TimeValue, format: TimePickerFormat, labels: PeriodLabels): string {
  if (format === '24h') {
    return `${pad2(time.hours)}:${pad2(time.minutes)}`;
  }
  const label = periodOf(time.hours) === 'am' ? labels.am : labels.pm;
  return `${to12h(time.hours)}:${pad2(time.minutes)} ${label}`;
}

function normalize(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[.\s]/g, '').toLowerCase();
}

/**
 * Reads a time typed by hand. Lenient on purpose: `14:30`, `14h30`, `14.30`, `1430`, `9`,
 * `2:30 pm`, `2:30p`, `2 PM`, `14:30:00` and the period labels of the locale are all understood.
 * Returns `null` when the text is not a time.
 */
export function parseTime(text: string, labels?: PeriodLabels): TimeValue | null {
  let rest = (text ?? '').trim();
  if (!rest) {
    return null;
  }

  let period: TimePeriod | null = null;
  const candidates: Array<[string, TimePeriod]> = [];
  if (labels) {
    candidates.push([normalize(labels.am), 'am'], [normalize(labels.pm), 'pm']);
  }
  candidates.push(['am', 'am'], ['pm', 'pm'], ['a', 'am'], ['p', 'pm']);
  const compact = normalize(rest);
  for (const [label, value] of candidates) {
    if (!label) {
      continue;
    }
    if (compact.endsWith(label) || compact.startsWith(label)) {
      period = value;
      const digits = compact.endsWith(label) ? compact.slice(0, -label.length) : compact.slice(label.length);
      rest = digits;
      break;
    }
  }

  const match = /^(\d{1,2})(?:\s*[:hH.\s]\s*(\d{1,2})?(?:\s*:\s*\d{1,2})?)?$/.exec(rest.trim())
    ?? /^(\d{1,2})(\d{2})$/.exec(rest.trim());
  if (!match) {
    return null;
  }
  let hours = parseInt(match[1], 10);
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  if (minutes > 59) {
    return null;
  }
  if (period) {
    if (hours < 1 || hours > 12) {
      return null;
    }
    hours = from12h(hours, period);
  } else if (hours > 23) {
    return null;
  }
  return { hours, minutes };
}

/** Whether a time is inside the bounds; a missing bound does not limit. */
export function isWithin(time: TimeValue, min: TimeValue | null, max: TimeValue | null): boolean {
  const t = toMinutes(time);
  if (min && t < toMinutes(min)) {
    return false;
  }
  if (max && t > toMinutes(max)) {
    return false;
  }
  return true;
}

/** The time nearest to `time` that is inside the bounds and on the step. */
export function clampTime(time: TimeValue, min: TimeValue | null, max: TimeValue | null, step = 1): TimeValue {
  let t = toMinutes(time);
  const lo = min ? toMinutes(min) : 0;
  const hi = max ? toMinutes(max) : MINUTES_PER_DAY - 1;
  if (step > 1) {
    t = Math.round(t / step) * step;
  }
  if (t < lo) {
    t = step > 1 ? Math.ceil(lo / step) * step : lo;
  }
  if (t > hi) {
    t = step > 1 ? Math.floor(hi / step) * step : hi;
  }
  return fromMinutes(Math.min(Math.max(t, 0), MINUTES_PER_DAY - 1));
}

/** Whether at least one minute of an hour can be chosen. */
export function isHourAvailable(hour: number, min: TimeValue | null, max: TimeValue | null, step = 1): boolean {
  for (let m = 0; m < 60; m += Math.min(step, 60)) {
    if ((hour * 60 + m) % step === 0 && isWithin({ hours: hour, minutes: m }, min, max)) {
      return true;
    }
  }
  return false;
}

/** Whether a minute can be chosen within an hour. */
export function isMinuteAvailable(hour: number, minute: number, min: TimeValue | null, max: TimeValue | null, step = 1): boolean {
  return minute % step === 0 && isWithin({ hours: hour, minutes: minute }, min, max);
}
