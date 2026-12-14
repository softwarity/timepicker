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
  viewChildren,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatButton, MatIconButton } from '@angular/material/button';
import { ClockDial } from './clock-dial';
import { ScrollField } from '@softwarity/scroll-fields';
import type { ScrollFieldOption } from '@softwarity/scroll-fields';
import {
  PeriodLabels,
  TimePeriod,
  TimePickerFormat,
  TimePickerMode,
  TimePickerOrientation,
  TimePickerVariant,
  TimePickerView,
  TimeValue,
  clampTime,
  from12h,
  isHourAvailable,
  isMinuteAvailable,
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
  switchToScroll: string;
  invalidTime: string;
}

/**
 * Content of the time picker: headline (baseline), hour and minute fields, AM/PM,
 * dial, text fields or scroll fields, and the actions. Internal: rendered by `TimePicker`
 * in its overlay, and by `TimePickerInline` in the page.
 */
@Component({
  selector: 'time-picker-panel',
  templateUrl: './time-picker-panel.html',
  styleUrl: './time-picker-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ClockDial, ScrollField, MatButton, MatIconButton, NgTemplateOutlet],
  host: {
    'class': 'time-picker-panel',
    '[attr.role]': 'inline() ? "group" : "dialog"',
    '[attr.id]': 'panelId()',
    '[attr.aria-label]': 'ariaLabel() || null',
    '[attr.aria-labelledby]': 'ariaLabel() ? null : (ariaLabelledby() || (showHeadline() ? headlineId : null))',
    '[class.time-picker-panel-expressive]': 'variant() === "expressive"',
    '[class.time-picker-panel-inline]': 'inline()',
    '[class.time-picker-panel-horizontal]': 'orientation() === "horizontal" && mode() === "dial"',
    '[class.time-picker-panel-dial]': 'mode() === "dial"',
    '[class.time-picker-panel-input]': 'mode() === "input"',
    '[class.time-picker-panel-scroll]': 'mode() === "scroll"',
    '[class.time-picker-panel-24h]': 'format() === "24h"',
    '[class.time-picker-panel-actions-top]': 'actionsOnTop() && !inline()',
    '(keydown)': 'onKeydown($event)',
  },
})
export class TimePickerPanel {
  readonly panelId = input<string | null>(null);
  readonly initialTime = input<TimeValue>({ hours: 0, minutes: 0 });
  readonly format = input<TimePickerFormat>('12h');
  readonly initialMode = input<TimePickerMode>('dial');
  /** Dial view to show, following the segment edited in the input. */
  readonly activeView = input<TimePickerView | null>(null);
  /** Whether the panel takes the focus when it is shown. */
  readonly autoFocus = input(true);
  /** Mode the keyboard input switches back to; by default `scroll` when opened in it, else `dial`. */
  readonly homeMode = input<'dial' | 'scroll' | null>(null);
  readonly variant = input<TimePickerVariant>('baseline');
  /** In the page: no container, no actions, every change is emitted at once. */
  readonly inline = input(false);
  readonly orientation = input<TimePickerOrientation>('vertical');
  readonly min = input<TimeValue | null>(null);
  readonly max = input<TimeValue | null>(null);
  readonly step = input(1);
  readonly autoSwitchToMinutes = input(true);
  readonly hideModeToggle = input(false);
  /** The mode toggle, Cancel and OK on top of the panel instead of at the bottom. */
  readonly actionsOnTop = input(false);
  readonly headline = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly ariaLabelledby = input<string | null>(null);
  readonly periodLabels = input<PeriodLabels>({ am: 'AM', pm: 'PM' });
  readonly texts = input.required<TimePickerPanelTexts>();

  readonly confirmed = output<TimeValue>();
  /** Emits every change of the time (used inline). */
  readonly timeChange = output<TimeValue>();
  readonly cancelled = output<void>();
  /** The size of the panel may have changed (mode switch): the popup re-measures its position. */
  readonly layoutChanged = output<void>();

  protected readonly headlineId = `${Math.random().toString(36).slice(2)}-headline`;

  /** The time being edited, committed on OK. */
  protected readonly time = linkedSignal(() => this.initialTime());
  protected readonly mode = linkedSignal(() => this.initialMode());
  protected readonly view = linkedSignal<TimePickerView>(() => this.activeView() ?? 'hours');

  protected readonly is24h = computed(() => this.format() === '24h');
  protected readonly period = computed<TimePeriod>(() => periodOf(this.time().hours));

  /** M3 Expressive writes the hour on two digits in 12-hour format too (07). */
  protected readonly hourText = computed(() => {
    const h = this.time().hours;
    if (this.is24h()) {
      return pad2(h);
    }
    return this.variant() === 'expressive' ? pad2(to12h(h)) : `${to12h(h)}`;
  });
  protected readonly minuteText = computed(() => pad2(this.time().minutes));

  /** Inline, the wheels and the text fields have the mode toggle beside them; the dial has it below, as in the popup. */
  protected readonly sideToggle = computed(() => this.inline() && !this.hideModeToggle() && this.mode() !== 'dial');

  protected readonly home = computed<'dial' | 'scroll'>(() =>
    this.homeMode() ?? (this.initialMode() === 'scroll' ? 'scroll' : 'dial'));

  /** M3 Expressive dropped the headline; a custom one is still shown. */
  protected readonly showHeadline = computed(() =>
    !this.inline() && (this.headline() !== null || this.variant() === 'baseline'));

  protected readonly headlineText = computed(() =>
    this.headline() ?? (this.mode() === 'input' ? this.texts().enterTime : this.texts().selectTime));

  protected readonly toggleLabel = computed(() => {
    const texts = this.texts();
    if (this.mode() !== 'input') {
      return texts.switchToInput;
    }
    return this.home() === 'scroll' ? texts.switchToScroll : texts.switchToDial;
  });

  /** Whether each period has at least one time inside the bounds. */
  protected readonly periodAvailable = computed(() => {
    const min = this.min();
    const max = this.max();
    return {
      am: isWithin({ hours: 11, minutes: 59 }, min, null),
      pm: isWithin({ hours: 12, minutes: 0 }, null, max),
    };
  });

  // ------------------------------------------------------------ scroll mode

  protected readonly hourOptions = computed<ScrollFieldOption<number>[]>(() => {
    const min = this.min();
    const max = this.max();
    const step = this.step();
    if (this.is24h()) {
      return Array.from({ length: 24 }, (_, h) => ({ value: h, label: pad2(h), disabled: !isHourAvailable(h, min, max, step) }));
    }
    const period = this.period();
    return [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(h => ({
      value: h,
      label: pad2(h),
      disabled: !isHourAvailable(from12h(h, period), min, max, step),
    }));
  });

  /** The hour on the wheel: 0-23, or 12, 1-11. */
  protected readonly hourValue = computed(() => {
    const hours = this.time().hours;
    return this.is24h() ? hours : to12h(hours);
  });

  /** Minutes on the scroll field: every `step` minutes (every minute for steps of an hour or more). */
  private readonly minuteStepOnField = computed(() => (this.step() < 60 && 60 % this.step() === 0 ? this.step() : 1));

  protected readonly minuteOptions = computed<ScrollFieldOption<number>[]>(() => {
    const step = this.minuteStepOnField();
    const hours = this.time().hours;
    const min = this.min();
    const max = this.max();
    return Array.from({ length: 60 / step }, (_, i) => i * step).map(m => ({
      value: m,
      label: pad2(m),
      disabled: !isMinuteAvailable(hours, m, min, max, this.step()),
    }));
  });

  protected readonly minuteValue = computed(() => {
    const step = this.minuteStepOnField();
    return (Math.round(this.time().minutes / step) * step) % 60;
  });

  protected onScrollHour(value: number | null): void {
    if (value === null) {
      return;
    }
    const { hours, minutes } = this.time();
    const next = this.is24h() ? value : from12h(value, periodOf(hours));
    this.setTime(clampTime({ hours: next, minutes }, this.min(), this.max(), this.step()));
  }

  protected onScrollMinute(value: number | null): void {
    if (value === null) {
      return;
    }
    this.setTime(clampTime({ hours: this.time().hours, minutes: value }, this.min(), this.max(), this.step()));
  }

  // ------------------------------------------------------------ input mode

  protected readonly hourField = signal('');
  protected readonly minuteField = signal('');
  protected readonly hourInvalid = signal(false);
  protected readonly minuteInvalid = signal(false);
  protected readonly outOfRange = computed(() => !isWithin(this.time(), this.min(), this.max()));

  private readonly hourInput = viewChild<ElementRef<HTMLInputElement>>('hourInput');
  private readonly minuteInput = viewChild<ElementRef<HTMLInputElement>>('minuteInput');
  private readonly dial = viewChild(ClockDial);
  private readonly scrollFields = viewChildren(ScrollField);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    // Focus the dial, the hour field or the hour wheel, as soon as the panel is shown and on every mode switch.
    let first = true;
    effect(() => {
      const mode = this.mode();
      untracked(() => {
        // Inline, or opened from the input, the picker does not take the focus when it is shown.
        const focus = !(first && (this.inline() || !this.autoFocus()));
        first = false;
        if (mode === 'input') {
          this.hourField.set(this.hourText());
          this.minuteField.set(this.minuteText());
          this.hourInvalid.set(false);
          this.minuteInvalid.set(false);
        }
        afterNextRender(() => {
          if (focus) {
            this.focusInitial();
          }
          this.layoutChanged.emit();
        }, { injector: this.injector });
      });
    });

    // The time typed in the input while the popup is open: the text fields show it too.
    effect(() => {
      this.initialTime();
      untracked(() => {
        const active = document.activeElement;
        if (this.mode() === 'input' && !(active && this.host.nativeElement.contains(active))) {
          this.setFieldText('hour', this.hourText());
          this.setFieldText('minute', this.minuteText());
          this.hourInvalid.set(false);
          this.minuteInvalid.set(false);
        }
      });
    });
  }

  // ------------------------------------------------------------ dial mode

  protected selectView(view: TimePickerView): void {
    this.view.set(view);
  }

  protected onDialChange(time: TimeValue): void {
    this.setTime(time);
  }

  /** Changes the time being edited; inline, the change is published at once. */
  private setTime(time: TimeValue): void {
    const current = this.time();
    if (current.hours === time.hours && current.minutes === time.minutes) {
      return;
    }
    this.time.set(time);
    if (this.inline() && isWithin(time, this.min(), this.max())) {
      this.timeChange.emit(time);
    }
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
    this.setTime(clampTime(next, this.min(), this.max(), this.step()));
    if (this.mode() === 'input') {
      this.setFieldText('hour', this.hourText());
      this.setFieldText('minute', this.minuteText());
    }
  }

  protected toggleMode(): void {
    if (this.mode() === 'input' && !this.commitFields()) {
      return;
    }
    this.mode.set(this.mode() === 'input' ? this.home() : 'input');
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
        this.setTime({ hours: next, minutes });
        this.setFieldText('hour', this.hourText());
        this.hourInvalid.set(false);
      } else {
        const step = Math.min(this.step(), 60);
        const next = (Math.round(minutes / step) * step + delta * step + 60) % 60;
        this.setTime({ hours, minutes: next });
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
    this.setTime({ hours: hours ?? current.hours, minutes: minutes ?? current.minutes });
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
    if (this.inline()) {
      return;
    }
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

  /** Focuses the dial, the hour field or the hour wheel, unless the focus is already in the panel. */
  focusInitial(): void {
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
    } else if (this.mode() === 'scroll') {
      this.scrollFields()[0]?.focus();
    } else {
      this.dial()?.focus();
    }
  }
}
