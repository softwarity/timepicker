import { InjectionToken } from '@angular/core';
import { TimePickerActionsPosition, TimePickerMode, TimePickerVariant } from './time-utils';

/** Defaults shared by every time picker of the application. */
export interface TimePickerDefaultOptions {
  /** `12h`, `24h`, or `auto` to follow the locale. Default `auto`. */
  format?: '12h' | '24h' | 'auto';
  /** Mode the picker opens in: `dial`, `input` or `scroll`. Default `dial`. */
  mode?: TimePickerMode;
  /** `baseline` (Material Design 3) or `expressive` (M3 Expressive). Default `baseline`. */
  variant?: TimePickerVariant;
  /** `vertical`, `horizontal`, or `auto` (horizontal on a short landscape screen). Default `auto`. */
  orientation?: 'vertical' | 'horizontal' | 'auto';
  /** Open as a centered dialog over a scrim instead of below the field. Default `false`. */
  modal?: boolean;
  /** Move to the minutes once an hour is picked on the dial. Default `true`. */
  autoSwitchToMinutes?: boolean;
  /** Hide the button switching to the keyboard input and back. Default `false`. */
  hideModeToggle?: boolean;
  /** Where the popup puts its actions: `bottom`, `top`, or `near` the field. Default `bottom`. */
  actionsPosition?: TimePickerActionsPosition;
  /** Minute step, as `mat-timepicker` writes intervals (`15m`, `1h`, seconds). Default 1 minute. */
  interval?: number | string;
}

export const TIME_PICKER_DEFAULT_OPTIONS = new InjectionToken<TimePickerDefaultOptions>('TIME_PICKER_DEFAULT_OPTIONS');

/** Sets the defaults of every time picker below this injector. */
export function provideTimePickerOptions(options: TimePickerDefaultOptions) {
  return { provide: TIME_PICKER_DEFAULT_OPTIONS, useValue: options };
}
