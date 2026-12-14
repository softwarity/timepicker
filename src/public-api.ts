/*
 * Public API Surface of @softwarity/timepicker
 */

import { NgModule } from '@angular/core';
import { TimePicker } from './lib/time-picker';
import { TimePickerInput } from './lib/time-picker-input';
import { TimePickerToggle } from './lib/time-picker-toggle';
import { TimePickerInline } from './lib/time-picker-inline';

export { TimePicker } from './lib/time-picker';
export type { TimePickerSelected, TimePickerConnectedInput } from './lib/time-picker';
export { TimePickerInput } from './lib/time-picker-input';
export { TimePickerToggle } from './lib/time-picker-toggle';
export { TimePickerInline } from './lib/time-picker-inline';
export { TimePickerIntl } from './lib/time-picker-intl';
export { TIME_PICKER_DEFAULT_OPTIONS, provideTimePickerOptions } from './lib/time-picker-options';
export type { TimePickerDefaultOptions } from './lib/time-picker-options';
export { parseTime, formatTime, parseInterval } from './lib/time-utils';
export type {
  TimeValue,
  TimePickerActionsPosition,
  TimePickerFormat,
  TimePickerMode,
  TimePickerOrientation,
  TimePickerVariant,
  TimePickerView,
  PeriodLabels,
} from './lib/time-utils';

/** The picker, its input, its toggle and the inline picker, for NgModule-based code. Standalone code imports them directly. */
@NgModule({
  imports: [TimePicker, TimePickerInput, TimePickerToggle, TimePickerInline],
  exports: [TimePicker, TimePickerInput, TimePickerToggle, TimePickerInline],
})
export class TimePickerModule {}
