/*
 * Public API Surface of @softwarity/timepicker
 */

import { NgModule } from '@angular/core';
import { TimePicker } from './lib/time-picker';
import { TimePickerInput } from './lib/time-picker-input';
import { TimePickerToggle } from './lib/time-picker-toggle';

export { TimePicker } from './lib/time-picker';
export type { TimePickerSelected, TimePickerConnectedInput } from './lib/time-picker';
export { TimePickerInput } from './lib/time-picker-input';
export { TimePickerToggle } from './lib/time-picker-toggle';
export { TimePickerIntl } from './lib/time-picker-intl';
export { TIME_PICKER_DEFAULT_OPTIONS, provideTimePickerOptions } from './lib/time-picker-options';
export type { TimePickerDefaultOptions } from './lib/time-picker-options';
export { parseTime, formatTime, parseInterval } from './lib/time-utils';
export type {
  TimeValue,
  TimePickerFormat,
  TimePickerMode,
  TimePickerOrientation,
  TimePickerView,
  PeriodLabels,
} from './lib/time-utils';

/** The picker, its input and its toggle, for NgModule-based code. Standalone code imports them directly. */
@NgModule({
  imports: [TimePicker, TimePickerInput, TimePickerToggle],
  exports: [TimePicker, TimePickerInput, TimePickerToggle],
})
export class TimePickerModule {}
