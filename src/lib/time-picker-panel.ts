import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatButton, MatIconButton } from '@angular/material/button';
import { ClockDial } from './clock-dial';
import {
  PeriodLabels,
  TimePeriod,
  TimePickerFormat,
  TimePickerMode,
  TimePickerOrientation,
  TimePickerView,
  TimeValue,
  clampTime,
  from12h,
  isWithin,
  pad2,
  periodOf,
  to12h,
} from './time-utils';

/** Texts the panel needs, resolved by the picker from its `TimePickerIntl`. */
export interface TimePickerPanelTexts {
  selectTime: string;
  enterTime: string;
  cancel: string;
  ok: string;
  hour: string;
  minute: string;
  period: string;
  switchToInput: string;
  switchToDial: string;
  invalidTime: string;
}

/**
 * Content of the opened time picker: headline, hour and minute selectors, AM/PM,
 * dial or text fields, and the actions. Internal: rendered by `TimePicker` in its overlay.
 */
@Component({
  selector: 'time-picker-panel',
  templateUrl: './time-picker-panel.html',
  styleUrl: './time-picker-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ClockDial, MatButton, MatIconButton, NgTemplateOutlet],
  host: {
    'class': 'time-picker-panel',
    'role': 'dialog',
    '[attr.id]': 'panelId()',
    '[attr.aria-label]': 'ariaLabel() || null',
    '[attr.aria-labelledby]': 'ariaLabel() ? null : (ariaLabelledby() || headlineId)',
    '[class.time-picker-panel-horizontal]': 'orientation() === "horizontal" && mode() === "dial"',
    '[class.time-picker-panel-input]': 'mode() === "input"',
    '[class.time-picker-panel-24h]': 'format() === "24h"',
    '(keydown)': 'onKeydown($event)',
  },
})
export class TimePickerPanel {
  readonly panelId = input<string | null>(null);
  readonly initialTime = input<TimeValue>({ hours: 0, minutes: 0 });
  readonly format = input<TimePickerFormat>('12h');
  readonly initialMode = input<TimePickerMode>('dial');
  readonly orientation = input<TimePickerOrientation>('vertical');
  readonly min = input<TimeValue | null>(null);
  readonly max = input<TimeValue | null>(null);
  readonly step = input(1);
  readonly autoSwitchToMinutes = input(true);
  readonly hideModeToggle = input(false);
  readonly headline = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly ariaLabelledby = input<string | null>(null);
  readonly periodLabels = input<PeriodLabels>({ am: 'AM', pm: 'PM' });
  readonly texts = input.required<TimePickerPanelTexts>();

  readonly confirmed = output<TimeValue>();
  readonly cancelled = output<void>();
  /** The size of the panel may have changed (mode switch): the popup re-measures its position. */
  readonly layoutChanged = output<void>();

  protected readonly headlineId = `${Math.random().toString(36).slice(2)}-headline`;

  /** The time being edited, committed on OK. */
  protected readonly time = linkedSignal(() => this.initialTime());
  protected readonly mode = linkedSignal(() => this.initialMode());
  protected readonly view = signal<TimePickerView>('hours');

  protected readonly is24h = computed(() => this.format() === '24h');
  protected readonly period = computed<TimePeriod>(() => periodOf(this.time().hours));

  protected readonly hourText = computed(() => {
    const h = this.time().hours;
    return this.is24h() ? pad2(h) : `${to12h(h)}`;
  });
  protected readonly minuteText = computed(() => pad2(this.time().minutes));

  protected readonly headlineText = computed(() =>
    this.headline() ?? (this.mode() === 'dial' ? this.texts().selectTime : this.texts().enterTime));

  /** Whether each period has at least one time inside the bounds. */
  protected readonly periodAvailable = computed(() => {
    const min = this.min();
    const max = this.max();
    return {
      am: isWithin({ hours: 11, minutes: 59 }, min, null),
      pm: isWithin({ hours: 12, minutes: 0 }, null, max),
    };
  });

  // ------------------------------------------------------------ input mode

  protected readonly hourField = signal('');
  protected readonly minuteField = signal('');
  protected readonly hourInvalid = signal(false);
  protected readonly minuteInvalid = signal(false);
  protected readonly outOfRange = computed(() => !isWithin(this.time(), this.min(), this.max()));

  private readonly hourInput = viewChild<ElementRef<HTMLInputElement>>('hourInput');
  private readonly minuteInput = viewChild<ElementRef<HTMLInputElement>>('minuteInput');
  private readonly dial = viewChild(ClockDial);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    // Focus the dial, or the hour field, as soon as the panel is shown and on every mode switch.
    effect(() => {
      const mode = this.mode();
      untracked(() => {
        if (mode === 'input') {
          this.hourField.set(this.hourText());
          this.minuteField.set(this.minuteText());
          this.hourInvalid.set(false);
          this.minuteInvalid.set(false);
        }
        afterNextRender(() => {
          this.focusInitial();
          this.layoutChanged.emit();
        }, { injector: this.injector });
      });
    });
  }

  // ------------------------------------------------------------ dial mode

  protected selectView(view: TimePickerView): void {
    this.view.set(view);
  }

  protected onDialChange(time: TimeValue): void {
    this.time.set(time);
  }

  protected onHourPicked(): void {
    if (this.autoSwitchToMinutes()) {
      setTimeout(() => this.view.set('minutes'), 100);
    }
  }

  protected setPeriod(period: TimePeriod): void {
    const { hours, minutes } = this.time();
    if (periodOf(hours) === period) {
      return;
    }
    const next = { hours: from12h(to12h(hours), period), minutes };
    this.time.set(clampTime(next, this.min(), this.max(), this.step()));
    if (this.mode() === 'input') {
      this.setFieldText('hour', this.hourText());
      this.setFieldText('minute', this.minuteText());
    }
  }

  protected toggleMode(): void {
    if (this.mode() === 'input' && !this.commitFields()) {
      return;
    }
    this.mode.set(this.mode() === 'dial' ? 'input' : 'dial');
    this.view.set('hours');
  }

  // ------------------------------------------------------------ text fields

  protected onFieldInput(field: 'hour' | 'minute', event: Event): void {
    const element = event.target as HTMLInputElement;
    const digits = element.value.replace(/\D/g, '').slice(0, 2);
    if (digits !== element.value) {
      element.value = digits;
    }
    if (field === 'hour') {
      this.hourField.set(digits);
      this.hourInvalid.set(false);
    } else {
      this.minuteField.set(digits);
      this.minuteInvalid.set(false);
    }
    this.applyFields(false);
    if (field === 'hour') {
      // Two digits, or a digit no hour starts with: on to the minutes.
      const first = parseInt(digits[0] ?? '', 10);
      const done = digits.length === 2 || (digits.length === 1 && first > (this.is24h() ? 2 : 1));
      if (done && this.parseHour(digits) !== null) {
        this.minuteInput()?.nativeElement.focus();
        this.minuteInput()?.nativeElement.select();
      }
    }
  }

  protected onFieldKeydown(field: 'hour' | 'minute', event: KeyboardEvent): void {
    const delta = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
    if (delta) {
      event.preventDefault();
      const { hours, minutes } = this.time();
      if (field === 'hour') {
        const next = this.is24h()
          ? (hours + delta + 24) % 24
          : from12h(((to12h(hours) - 1 + delta + 12) % 12) + 1, periodOf(hours));
        this.time.set({ hours: next, minutes });
        this.setFieldText('hour', this.hourText());
        this.hourInvalid.set(false);
      } else {
        const step = Math.min(this.step(), 60);
        const next = (Math.round(minutes / step) * step + delta * step + 60) % 60;
        this.time.set({ hours, minutes: next });
        this.setFieldText('minute', this.minuteText());
        this.minuteInvalid.set(false);
      }
    } else if (field === 'minute' && event.key === 'Backspace' && !this.minuteField()) {
      event.preventDefault();
      this.hourInput()?.nativeElement.focus();
    }
  }

  protected onFieldBlur(field: 'hour' | 'minute'): void {
    this.applyFields(false);
    if (field === 'hour' && this.hourField()) {
      const valid = this.parseHour(this.hourField()) !== null;
      this.hourInvalid.set(!valid);
      if (valid) {
        this.setFieldText('hour', this.hourText());
      }
    }
    if (field === 'minute' && this.minuteField()) {
      const valid = this.parseMinute(this.minuteField()) !== null;
      this.minuteInvalid.set(!valid);
      if (valid) {
        this.setFieldText('minute', this.minuteText());
      }
    }
  }

  /** Writes a field, in the signal and in the element: the binding skips a value it already wrote. */
  private setFieldText(field: 'hour' | 'minute', text: string): void {
    (field === 'hour' ? this.hourField : this.minuteField).set(text);
    const element = (field === 'hour' ? this.hourInput() : this.minuteInput())?.nativeElement;
    if (element && element.value !== text) {
      element.value = text;
    }
  }

  private parseHour(text: string): number | null {
    if (!/^\d{1,2}$/.test(text)) {
      return null;
    }
    const value = parseInt(text, 10);
    if (this.is24h()) {
      return value <= 23 ? value : null;
    }
    return value >= 1 && value <= 12 ? from12h(value, this.period()) : null;
  }

  private parseMinute(text: string): number | null {
    if (!/^\d{1,2}$/.test(text)) {
      return null;
    }
    const value = parseInt(text, 10);
    return value <= 59 ? value : null;
  }

  /** Copies valid fields into the time; with `strict`, flags the invalid ones. */
  private applyFields(strict: boolean): boolean {
    const hours = this.parseHour(this.hourField());
    const minutes = this.parseMinute(this.minuteField());
    if (strict) {
      this.hourInvalid.set(hours === null);
      this.minuteInvalid.set(minutes === null);
    }
    const current = this.time();
    this.time.set({ hours: hours ?? current.hours, minutes: minutes ?? current.minutes });
    return hours !== null && minutes !== null;
  }

  private commitFields(): boolean {
    const valid = this.applyFields(true);
    if (!valid) {
      (this.hourInvalid() ? this.hourInput() : this.minuteInput())?.nativeElement.focus();
    }
    return valid;
  }

  // ------------------------------------------------------------ actions

  protected confirm(): void {
    if (this.mode() === 'input' && !this.commitFields()) {
      return;
    }
    if (this.outOfRange()) {
      return;
    }
    this.confirmed.emit(this.time());
  }

  protected cancel(): void {
    this.cancelled.emit();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      this.cancel();
      return;
    }
    if (event.key === 'Enter') {
      const target = event.target as HTMLElement;
      // Buttons answer Enter themselves.
      if (target.tagName !== 'BUTTON') {
        event.preventDefault();
        this.confirm();
      }
    }
  }

  private focusInitial(): void {
    const active = document.activeElement;
    if (active && this.host.nativeElement.contains(active) && active.tagName !== 'BODY' && active !== this.host.nativeElement) {
      // Keep the focus where the user put it (the mode toggle, for instance).
      if (!(active as HTMLElement).classList.contains('time-picker-mode-toggle')) {
        return;
      }
    }
    if (this.mode() === 'input') {
      const field = this.hourInput()?.nativeElement;
      field?.focus();
      field?.select();
    } else {
      this.dial()?.focus();
    }
  }
}
