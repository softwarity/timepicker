import {
  PeriodLabels,
  TimePeriod,
  TimePickerFormat,
  TimeValue,
  from12h,
  isWithin,
  pad2,
  periodOf,
  to12h,
} from './time-utils';

/**
 * The parts of the text of `input[timePicker]` edited one at a time, like the segments of
 * `<input type="time">`: `21:19`, or `9:19 PM`. The separators are not editable.
 */
export type SegmentKind = 'hour' | 'minute' | 'period';

/** The value of each segment; `null` while it is empty (shown `--`). The hour is the one shown: 1 – 12 in 12-hour format. */
export interface Segments {
  hour: number | null;
  minute: number | null;
  period: TimePeriod | null;
}

export interface SegmentRange {
  kind: SegmentKind;
  start: number;
  end: number;
}

export const EMPTY_SEGMENTS: Segments = { hour: null, minute: null, period: null };

const PLACEHOLDER = '--';

export function segmentKinds(format: TimePickerFormat): SegmentKind[] {
  return format === '24h' ? ['hour', 'minute'] : ['hour', 'minute', 'period'];
}

export function isEmptySegments(s: Segments): boolean {
  return s.hour === null && s.minute === null && s.period === null;
}

export function timeToSegments(time: TimeValue, format: TimePickerFormat): Segments {
  return format === '24h'
    ? { hour: time.hours, minute: time.minutes, period: null }
    : { hour: to12h(time.hours), minute: time.minutes, period: periodOf(time.hours) };
}

export function segmentsToTime(s: Segments, format: TimePickerFormat): TimeValue | null {
  if (s.hour === null || s.minute === null) {
    return null;
  }
  if (format === '24h') {
    return s.hour <= 23 ? { hours: s.hour, minutes: s.minute } : null;
  }
  if (s.period === null || s.hour < 1 || s.hour > 12) {
    return null;
  }
  return { hours: from12h(s.hour, s.period), minutes: s.minute };
}

/**
 * Writes the segments the way `formatTime` writes a time (`21:19`, `9:19 PM`), with `--` for the
 * empty ones. `pending` holds the digits typed so far in a segment, shown as typed.
 */
export function renderSegments(
  s: Segments,
  format: TimePickerFormat,
  labels: PeriodLabels,
  pending?: { kind: SegmentKind; digits: string } | null,
): { text: string; ranges: SegmentRange[] } {
  const parts: Array<[SegmentKind, string]> = [];
  const hour = pending?.kind === 'hour' && pending.digits
    ? (format === '24h' ? pending.digits.padStart(2, '0') : pending.digits)
    : s.hour === null ? PLACEHOLDER : format === '24h' ? pad2(s.hour) : `${s.hour}`;
  const minute = pending?.kind === 'minute' && pending.digits
    ? pending.digits.padStart(2, '0')
    : s.minute === null ? PLACEHOLDER : pad2(s.minute);
  parts.push(['hour', hour], ['minute', minute]);
  if (format === '12h') {
    parts.push(['period', s.period === null ? PLACEHOLDER : s.period === 'am' ? labels.am : labels.pm]);
  }
  let text = '';
  const ranges: SegmentRange[] = [];
  parts.forEach(([kind, value], i) => {
    if (i === 1) {
      text += ':';
    } else if (i === 2) {
      text += ' ';
    }
    ranges.push({ kind, start: text.length, end: text.length + value.length });
    text += value;
  });
  return { text, ranges };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Reads text written by `renderSegments` (or `formatTime`); `null` when it has another shape. */
export function readSegments(text: string, format: TimePickerFormat, labels: PeriodLabels): Segments | null {
  const value = `(\\d{1,2}|${PLACEHOLDER})`;
  if (format === '24h') {
    const match = new RegExp(`^${value}:(\\d{2}|${PLACEHOLDER})$`).exec(text);
    if (!match) {
      return null;
    }
    const hour = match[1] === PLACEHOLDER ? null : parseInt(match[1], 10);
    const minute = match[2] === PLACEHOLDER ? null : parseInt(match[2], 10);
    if ((hour !== null && hour > 23) || (minute !== null && minute > 59)) {
      return null;
    }
    return { hour, minute, period: null };
  }
  const match = new RegExp(
    `^${value}:(\\d{2}|${PLACEHOLDER}) (${escapeRegExp(labels.am)}|${escapeRegExp(labels.pm)}|${PLACEHOLDER})$`,
  ).exec(text);
  if (!match) {
    return null;
  }
  const hour = match[1] === PLACEHOLDER ? null : parseInt(match[1], 10);
  const minute = match[2] === PLACEHOLDER ? null : parseInt(match[2], 10);
  if ((hour !== null && (hour < 1 || hour > 12)) || (minute !== null && minute > 59)) {
    return null;
  }
  const period = match[3] === PLACEHOLDER ? null : match[3] === labels.am ? 'am' : 'pm';
  return { hour, minute, period };
}

/** The segment at a caret position: the one containing it, else the one before it. */
export function segmentAt(ranges: SegmentRange[], caret: number): SegmentKind {
  let found = ranges[0];
  for (const range of ranges) {
    if (caret >= range.start) {
      found = range;
    }
  }
  return found.kind;
}

/**
 * Types a digit in a segment. The segment is complete (`advance`) once it has two digits,
 * or a digit no longer value starts with (`7` for an hour); until then the digits are `pending`.
 */
export function typeDigit(
  s: Segments,
  kind: 'hour' | 'minute',
  pending: string,
  digit: number,
  format: TimePickerFormat,
): { segments: Segments; pending: string; advance: boolean } {
  if (pending) {
    const value = parseInt(pending + digit, 10);
    const valid = kind === 'minute'
      ? value <= 59
      : format === '24h' ? value <= 23 : value >= 1 && value <= 12;
    if (valid) {
      return { segments: { ...s, [kind]: value }, pending: '', advance: true };
    }
    // Not a value with the digits before: the digit starts a new one.
    return typeDigit(s, kind, '', digit, format);
  }
  const largestFirst = kind === 'minute' ? 5 : format === '24h' ? 2 : 1;
  if (digit > largestFirst) {
    return { segments: { ...s, [kind]: digit }, pending: '', advance: true };
  }
  if (kind === 'hour' && format === '12h' && digit === 0) {
    // 0 is no hour on a 12-hour clock: wait for the next digit (09).
    return { segments: s, pending: '0', advance: false };
  }
  return { segments: { ...s, [kind]: digit }, pending: `${digit}`, advance: false };
}

/**
 * Moves a segment up or down, as the arrow keys do: the hours by one, the minutes by the step,
 * the period from one to the other. Each segment loops on its own, without carrying over to the
 * others. Values outside the bounds are skipped. An empty segment takes its
 * value from `start`.
 */
export function stepSegment(
  s: Segments,
  kind: SegmentKind,
  delta: 1 | -1,
  format: TimePickerFormat,
  step: number,
  min: TimeValue | null,
  max: TimeValue | null,
  start: TimeValue,
): Segments {
  if (s[kind] === null) {
    return { ...s, [kind]: timeToSegments(start, format)[kind] };
  }
  const minuteStep = step > 1 && step < 60 && 60 % step === 0 ? step : 1;
  const accept = (candidate: Segments): boolean => {
    const time = segmentsToTime(candidate, format);
    return !time || (isWithin(time, min, max) && (kind !== 'minute' || time.minutes % minuteStep === 0));
  };
  let candidate = s;
  const tries = kind === 'period' ? 1 : kind === 'hour' ? 24 : 60;
  for (let i = 0; i < tries; i++) {
    if (kind === 'period') {
      candidate = { ...candidate, period: candidate.period === 'am' ? 'pm' : 'am' };
    } else if (kind === 'hour') {
      const h = candidate.hour!;
      candidate = {
        ...candidate,
        hour: format === '24h' ? (h + delta + 24) % 24 : ((h - 1 + delta + 12) % 12) + 1,
      };
    } else {
      const m = candidate.minute!;
      // Off the step: to the next value on it in that direction.
      const aligned = delta > 0 ? Math.floor(m / minuteStep) * minuteStep + minuteStep : Math.ceil(m / minuteStep) * minuteStep - minuteStep;
      candidate = { ...candidate, minute: (aligned + 60) % 60 };
    }
    if (accept(candidate)) {
      return candidate;
    }
  }
  return s;
}
