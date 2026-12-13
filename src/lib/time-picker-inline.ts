import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  booleanAttribute,
  computed,
  forwardRef,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { DateAdapter, MAT_DATE_LOCALE, NativeDateAdapter } from '@angular/material/core';
import { map, startWith } from 'rxjs';
import { boundToTime, dateToTime, localeString, panelTexts } from './time-picker-common';
import { TimePickerIntl } from './time-picker-intl';
import { TIME_PICKER_DEFAULT_OPTIONS } from './time-picker-options';
import { TimePickerPanel } from './time-picker-panel';
import {
  PeriodLabels,
  TimePickerFormat,
  TimePickerOrientation,
  TimePickerVariant,
  TimeValue,
  clampTime,
  localeFormat,
  localePeriodLabels,
  parseInterval,
} from './time-utils';

/**
 * A time picker placed in the page: no popup and no OK button, the value changes as the user
 * turns the wheels, picks on the dial or types.
 *
 * ```html
 * <time-picker-inline [(value)]="alarm" />
 * <time-picker-inline formControlName="start" mode="dial" />
 * ```
 *
 * Values are dates of the application's `DateAdapter`, as with `input[timePicker]`.
 */
@Component({
  selector: 'time-picker-inline',
  exportAs: 'timePickerInline',
  imports: [TimePickerPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TimePickerInline), multi: true }],
  host: {
    'class': 'time-picker-inline',
    '[class.time-picker-inline-disabled]': 'disabled()',
    '[attr.inert]': 'disabled() ? "" : null',
    '[attr.aria-disabled]': 'disabled() || null',
    '(focusout)': 'onFocusOut($event)',
  },
  template: `
    <time-picker-panel
      [inline]="true"
      [initialTime]="time()"
      [format]="resolvedFormat()"
      [initialMode]="mode()"
      [homeMode]="mode() === 'dial' ? 'dial' : 'scroll'"
      [variant]="variant()"
      [orientation]="orientation()"
      [autoSwitchToMinutes]="autoSwitchToMinutes()"
      [min]="minTime()"
      [max]="maxTime()"
      [step]="minuteStep()"
      [hideModeToggle]="hideModeToggle()"
      [ariaLabel]="ariaLabel()"
      [ariaLabelledby]="ariaLabelledby()"
      [periodLabels]="periodLabels()"
      [texts]="texts()"
      (timeChange)="onTimeChange($event)" />
  `,
  styles: `
    :host {
      display: inline-block;
    }

    :host(.time-picker-inline-disabled) {
      opacity: 0.38;
      pointer-events: none;
    }
  `,
})
export class TimePickerInline<D> implements ControlValueAccessor {
  private readonly defaults = inject(TIME_PICKER_DEFAULT_OPTIONS, { optional: true }) ?? {};
  private readonly intl = inject(TimePickerIntl);
  private readonly locale = inject(MAT_DATE_LOCALE, { optional: true }) ?? inject(LOCALE_ID);
  private readonly dateAdapter: DateAdapter<D> =
    inject<DateAdapter<D>>(DateAdapter, { optional: true }) ?? (new NativeDateAdapter() as unknown as DateAdapter<D>);

  /** The selected time, as a date. Two-way bindable: `[(value)]`. */
  readonly value = model<D | null>(null);
  /** `12h` (with AM/PM), `24h`, or `auto` to follow the locale. */
  readonly format = input<TimePickerFormat | 'auto'>(this.defaults.format ?? 'auto');
  /** The `scroll` fields, the clock `dial`, or the keyboard `input`. */
  readonly mode = input<'scroll' | 'dial' | 'input'>('scroll');
  /** `expressive` (M3 Expressive) or `baseline` (Material Design 3). */
  readonly variant = input<TimePickerVariant>('expressive');
  /** With the dial: `vertical`, or `horizontal` (dial beside the time). */
  readonly orientation = input<TimePickerOrientation>('vertical');
  /** With the dial: move on to the minutes once an hour is picked. */
  readonly autoSwitchToMinutes = input(this.defaults.autoSwitchToMinutes ?? true, { transform: booleanAttribute });
  /** Earliest time: a date, or a string such as `08:30`. */
  readonly min = input<D | string | null>(null);
  /** Latest time: a date, or a string such as `18:00`. */
  readonly max = input<D | string | null>(null);
  /** Minute step, written as `mat-timepicker` writes its interval: `15m`, `1h` or seconds. */
  readonly interval = input<number | string | null>(this.defaults.interval ?? null);
  /** Hide the button that switches to the keyboard input and back. */
  readonly hideModeToggle = input(this.defaults.hideModeToggle ?? false, { transform: booleanAttribute });
  readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });
  readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });
  readonly ariaLabelledby = input<string | null>(null, { alias: 'aria-labelledby' });

  private readonly accessorDisabled = signal(false);
  /** Whether the picker is disabled, by the template or by the form. */
  readonly disabled = computed(() => this.disabledInput() || this.accessorDisabled());

  protected readonly minTime = computed(() => boundToTime(this.dateAdapter, this.min()));
  protected readonly maxTime = computed(() => boundToTime(this.dateAdapter, this.max()));
  protected readonly minuteStep = computed(() => parseInterval(this.interval()));

  readonly resolvedFormat = computed<TimePickerFormat>(() => {
    const format = this.format();
    return format === 'auto' ? localeFormat(localeString(this.locale)) : format;
  });

  private readonly intlChanges = toSignal(this.intl.changes.pipe(startWith(null), map(() => ({}))), { requireSync: true });

  protected readonly periodLabels = computed<PeriodLabels>(() => {
    this.intlChanges();
    const fromLocale = localePeriodLabels(localeString(this.locale));
    return { am: this.intl.am ?? fromLocale.am, pm: this.intl.pm ?? fromLocale.pm };
  });

  protected readonly texts = computed(() => {
    this.intlChanges();
    return panelTexts(this.intl);
  });

  /** Time shown: the value, else the current time; kept within the bounds. */
  private readonly now = (() => {
    const date = new Date();
    return { hours: date.getHours(), minutes: date.getMinutes() };
  })();

  protected readonly time = computed<TimeValue>(() => {
    const time = dateToTime(this.dateAdapter, this.value()) ?? this.now;
    return clampTime(time, this.minTime(), this.maxTime(), this.minuteStep());
  });

  private onChange?: (value: D | null) => void;
  private onTouched?: () => void;

  protected onTimeChange(time: TimeValue): void {
    const adapter = this.dateAdapter;
    const base = adapter.getValidDateOrNull(adapter.deserialize(this.value())) ?? adapter.today();
    const date = adapter.setTime(base, time.hours, time.minutes, 0);
    this.value.set(date);
    this.onChange?.(date);
  }

  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!next || !(event.currentTarget as HTMLElement).contains(next)) {
      this.onTouched?.();
    }
  }

  // ------------------------------------------------------------ ControlValueAccessor

  writeValue(value: unknown): void {
    this.value.set(this.dateAdapter.getValidDateOrNull(this.dateAdapter.deserialize(value)));
  }

  registerOnChange(fn: (value: D | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.accessorDisabled.set(isDisabled);
  }
}
