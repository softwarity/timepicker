import { DateAdapter } from '@angular/material/core';
import { TimePickerIntl } from './time-picker-intl';
import { TimePickerPanelTexts } from './time-picker-panel';
import { TimeValue, parseTime } from './time-utils';

/** Locale as a string: some date adapters use locale objects (date-fns, Luxon), read their code. */
export function localeString(locale: unknown): string | undefined {
  if (typeof locale === 'string') {
    return locale;
  }
  const code = (locale as { code?: string; locale?: string } | null)?.code ?? (locale as { locale?: string } | null)?.locale;
  return typeof code === 'string' ? code : undefined;
}

/** The texts the panel shows, from the intl service. */
export function panelTexts(intl: TimePickerIntl): TimePickerPanelTexts {
  return {
    selectTime: intl.selectTime,
    enterTime: intl.enterTime,
    cancel: intl.cancel,
    ok: intl.ok,
    hour: intl.hour,
    minute: intl.minute,
    period: intl.period,
    switchToInput: intl.switchToInput,
    switchToDial: intl.switchToDial,
    switchToScroll: intl.switchToScroll,
    invalidTime: intl.invalidTime,
  };
}

/** Time of day of a date of the adapter, or `null` if it is not a valid date. */
export function dateToTime<D>(adapter: DateAdapter<D>, value: unknown): TimeValue | null {
  const date = adapter.getValidDateOrNull(adapter.deserialize(value));
  return date ? { hours: adapter.getHours(date), minutes: adapter.getMinutes(date) } : null;
}

/** A bound given as a date or as a string such as `08:30`. */
export function boundToTime<D>(adapter: DateAdapter<D>, value: D | string | null | undefined): TimeValue | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'string') {
    const parsed = parseTime(value);
    if (parsed) {
      return parsed;
    }
  }
  return dateToTime(adapter, value);
}
