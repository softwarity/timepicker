import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

/**
 * Texts of the time picker. Provide a subclass to translate them:
 *
 * ```ts
 * @Injectable()
 * export class FrTimePickerIntl extends TimePickerIntl {
 *   override selectTime = 'Choisir l’heure';
 * }
 * providers: [{ provide: TimePickerIntl, useClass: FrTimePickerIntl }]
 * ```
 *
 * Change texts at runtime then call `changes.next()`.
 */
@Injectable({ providedIn: 'root' })
export class TimePickerIntl {
  /** Emits when the texts change, so open pickers refresh. */
  readonly changes = new Subject<void>();

  /** Headline of the dial and scroll modes (baseline variant only). */
  selectTime = 'Select time';
  /** Headline of the input mode (baseline variant only). */
  enterTime = 'Enter time';
  cancel = 'Cancel';
  ok = 'OK';
  hour = 'Hour';
  minute = 'Minute';
  /** Label of the AM/PM group. */
  period = 'Period';
  /** AM / PM; left `null`, the labels of the locale are used. */
  am: string | null = null;
  pm: string | null = null;
  switchToInput = 'Switch to text input mode';
  switchToDial = 'Switch to clock mode';
  switchToScroll = 'Switch to scroll mode';
  /** Label of the button next to the input. */
  openPicker = 'Open time picker';
  /** Supporting text of an invalid field in the input mode. */
  invalidTime = 'Enter a valid time';
}
