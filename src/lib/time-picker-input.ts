import {
  Directive,
  ElementRef,
  LOCALE_ID,
  OnDestroy,
  OutputRefSubscription,
  Renderer2,
  booleanAttribute,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import { _getEventTarget, _getFocusedElementPierceShadowDom } from '@angular/cdk/platform';
import { toSignal } from '@angular/core/rxjs-interop';
import { DateAdapter, MAT_DATE_LOCALE, NativeDateAdapter } from '@angular/material/core';
import { MAT_FORM_FIELD } from '@angular/material/form-field';
import { MAT_INPUT_VALUE_ACCESSOR } from '@angular/material/input';
import { map, startWith } from 'rxjs';
import { TimePicker, TimePickerConnectedInput } from './time-picker';
import { localeString } from './time-picker-common';
import { TimePickerIntl } from './time-picker-intl';
import { TIME_PICKER_DEFAULT_OPTIONS } from './time-picker-options';
import {
  PeriodLabels,
  TimeValue,
  TimePickerFormat,
  TimePickerView,
  clampTime,
  formatTime,
  localeFormat,
  localePeriodLabels,
  parseInterval,
  parseTime,
  sameTime,
  toMinutes,
} from './time-utils';
import {
  EMPTY_SEGMENTS,
  SegmentKind,
  Segments,
  isEmptySegments,
  readSegments,
  renderSegments,
  segmentAt,
  segmentKinds,
  segmentsToTime,
  stepSegment,
  timeToSegments,
  typeDigit,
} from './time-segments';

/**
 * Connects an `<input>` to a `time-picker`. Works with `ngModel`, reactive forms, `[(value)]`
 * and `matInput`, like `input[matTimepicker]`.
 *
 * With a mouse and a keyboard, the text is edited segment by segment, like `<input type="time">`:
 * the hours, the minutes and AM/PM, reached with Tab or the arrows, changed with the up and down
 * arrows; the separators are not editable. On touch screens the text is typed freely.
 *
 * Without a picker (`<input matInput timePicker>`), the field is a time field on its own:
 * set its format and step with `timePickerFormat` and `timePickerInterval`.
 *
 * Values are dates, handled by the application's `DateAdapter` (the native one if none is
 * provided): only their time of day changes; the date part of the current value is kept.
 *
 * Validation errors: `timePickerParse` (text that is not a time), `timePickerMin`, `timePickerMax`.
 */
@Directive({
  selector: 'input[timePicker]',
  exportAs: 'timePickerInput',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TimePickerInput), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => TimePickerInput), multi: true },
    { provide: MAT_INPUT_VALUE_ACCESSOR, useExisting: forwardRef(() => TimePickerInput) },
  ],
  host: {
    'class': 'time-picker-input',
    // Digits of one width: the text does not shift as it is typed, in any font that has them.
    '[style.font-variant-numeric]': '"tabular-nums"',
    '[attr.aria-haspopup]': 'picker() ? "dialog" : null',
    '[attr.aria-expanded]': 'picker()?.isOpen() ?? null',
    '[attr.aria-controls]': 'picker()?.isOpen() ? picker()?.panelId : null',
    '[disabled]': 'disabled()',
    '(input)': 'handleInput($event)',
    '(blur)': 'handleBlur($event)',
    '(focus)': 'handleFocus($event)',
    '(mouseup)': 'handleMouseup()',
    '(keydown)': 'handleKeydown($event)',
  },
})
export class TimePickerInput<D> implements TimePickerConnectedInput<D>, ControlValueAccessor, Validator, OnDestroy {
  private readonly elementRef = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private readonly formField = inject(MAT_FORM_FIELD, { optional: true });
  private readonly dateAdapter: DateAdapter<D> =
    inject<DateAdapter<D>>(DateAdapter, { optional: true }) ?? (new NativeDateAdapter() as unknown as DateAdapter<D>);
  private readonly defaults = inject(TIME_PICKER_DEFAULT_OPTIONS, { optional: true }) ?? {};
  private readonly intl = inject(TimePickerIntl);
  private readonly locale = inject(MAT_DATE_LOCALE, { optional: true }) ?? inject(LOCALE_ID);

  /** The selected time, as a date. Two-way bindable: `[(value)]`. */
  readonly value = model<D | null>(null);
  /** The picker this input opens. Without one (`timePicker` alone), the field is edited on its own. */
  readonly timePicker = input<TimePicker<D> | '' | null | undefined>();
  /** Without a picker: `12h`, `24h`, or `auto` to follow the locale. With one, the picker's `format` applies. */
  readonly formatInput = input<TimePickerFormat | 'auto'>(this.defaults.format ?? 'auto', { alias: 'timePickerFormat' });
  /** Without a picker: minute step of the arrows (`15m`, `1h`…). With one, the picker's `interval` applies. */
  readonly intervalInput = input<number | string | null>(this.defaults.interval ?? null, { alias: 'timePickerInterval' });
  /** Earliest time: a date, or a string such as `08:30`. */
  readonly min = input<D | string | null>(null, { alias: 'timePickerMin' });
  /** Latest time: a date, or a string such as `18:00`. */
  readonly max = input<D | string | null>(null, { alias: 'timePickerMax' });
  /** Open the picker when the form field is clicked. */
  readonly openOnClick = input(true, { alias: 'timePickerOpenOnClick', transform: booleanAttribute });
  /** Disables the input and its picker. */
  readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });

  private readonly accessorDisabled = signal(false);
  /** Whether the input is disabled, by the template or by the form. */
  readonly disabled = computed(() => this.disabledInput() || this.accessorDisabled());

  /** The connected picker, if any. */
  protected readonly picker = computed(() => this.timePicker() || null);

  private readonly intlChanges = toSignal(this.intl.changes.pipe(startWith(null), map(() => ({}))), { requireSync: true });

  /** Hour cycle of the text: the picker's, else this input's. */
  readonly format = computed<TimePickerFormat>(() => {
    const picker = this.picker();
    if (picker) {
      return picker.resolvedFormat();
    }
    const format = this.formatInput();
    return format === 'auto' ? localeFormat(localeString(this.locale)) : format;
  });

  /** AM / PM labels: the picker's, else from the intl service or the locale. */
  readonly periodLabels = computed<PeriodLabels>(() => {
    const picker = this.picker();
    if (picker) {
      return picker.periodLabels();
    }
    this.intlChanges();
    const fromLocale = localePeriodLabels(localeString(this.locale));
    return { am: this.intl.am ?? fromLocale.am, pm: this.intl.pm ?? fromLocale.pm };
  });

  /** Minute step of the arrows: the picker's, else this input's. */
  readonly minuteStep = computed(() => this.picker()?.minuteStep() ?? parseInterval(this.intervalInput()));

  private readonly minTime = computed(() => this.toTime(this.min()));
  private readonly maxTime = computed(() => this.toTime(this.max()));

  private onChange?: (value: D | null) => void;
  private onTouched?: () => void;
  private validatorOnChange?: () => void;
  private lastValueValid = true;
  private minValid = true;
  private maxValid = true;
  private lastValidDate: D | null = null;
  private readonly cleanupClick: () => void;
  /** Segment edited, and the digits typed in it so far. */
  private activeSegment: SegmentKind | null = null;
  private pendingDigits = '';
  /** Segments on a mouse and keyboard; free typing on touch screens, where selecting parts of the text is unreliable. */
  private readonly segmented =
    !(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  private closedSubscription?: OutputRefSubscription;

  constructor() {
    const renderer = inject(Renderer2);
    this.cleanupClick = renderer.listen(this.getOverlayOrigin().nativeElement, 'click', this.handleClick);

    effect(() => {
      const picker = this.picker();
      picker?.registerInput(this);
      untracked(() => {
        this.closedSubscription?.unsubscribe();
        this.closedSubscription = picker?.closed.subscribe(() => this.onTouched?.());
      });
    });

    // Keep the text and the validity in sync with the value, the bounds and the format.
    effect(() => {
      const value = this.value();
      const min = this.minTime();
      const max = this.maxTime();
      this.format();
      this.periodLabels();
      untracked(() => {
        const prev = [this.lastValueValid, this.minValid, this.maxValid];
        const time = this.dateToTime(value);
        const textInvalid = !value && !!this.elementRef.nativeElement.value && !this.hasValidText();
        this.lastValueValid = (!value || time !== null) && !textInvalid;
        this.minValid = !min || !time || toMinutes(time) >= toMinutes(min);
        this.maxValid = !max || !time || toMinutes(time) <= toMinutes(max);
        if (!this.hasFocus()) {
          this.formatValue(value);
        }
        if (value && time) {
          this.lastValidDate = value;
        }
        if (prev[0] !== this.lastValueValid || prev[1] !== this.minValid || prev[2] !== this.maxValid) {
          this.validatorOnChange?.();
        }
      });
    });
  }

  // ------------------------------------------------------------ ControlValueAccessor

  writeValue(value: unknown): void {
    const date = this.dateAdapter.getValidDateOrNull(this.dateAdapter.deserialize(value));
    this.value.set(date);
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

  // ------------------------------------------------------------ Validator

  validate(control: AbstractControl): ValidationErrors | null {
    if (!this.lastValueValid) {
      return { timePickerParse: { text: this.elementRef.nativeElement.value } };
    }
    const actual = this.dateAdapter.getValidDateOrNull(this.dateAdapter.deserialize(control.value));
    if (!this.minValid) {
      return { timePickerMin: { min: this.min(), actual } };
    }
    if (!this.maxValid) {
      return { timePickerMax: { max: this.max(), actual } };
    }
    return null;
  }

  registerOnValidatorChange(fn: () => void): void {
    this.validatorOnChange = fn;
  }

  // ------------------------------------------------------------ TimePickerConnectedInput

  getTime(): TimeValue | null {
    return this.dateToTime(this.value());
  }

  getMinTime(): TimeValue | null {
    return this.minTime();
  }

  getMaxTime(): TimeValue | null {
    return this.maxTime();
  }

  getOverlayOrigin(): ElementRef<HTMLElement> {
    return (this.formField?.getConnectedOverlayOrigin() as ElementRef<HTMLElement> | undefined) ?? this.elementRef;
  }

  getLabelId(): string | null {
    return this.formField?.getLabelId() || null;
  }

  timePickerValueAssigned(time: TimeValue): D {
    const date = this.timeToDate(time);
    if (!sameTime(this.dateToTime(this.value()), time)) {
      this.assign(date, true);
    }
    this.formatValue(date);
    return date;
  }

  focus(): void {
    this.elementRef.nativeElement.focus();
  }

  hasFocus(): boolean {
    return _getFocusedElementPierceShadowDom() === this.elementRef.nativeElement;
  }

  ngOnDestroy(): void {
    this.cleanupClick();
    this.closedSubscription?.unsubscribe();
  }

  // ------------------------------------------------------------ host events

  protected handleInput(event: Event): void {
    this.activeSegment = null;
    this.pendingDigits = '';
    const text = (event.target as HTMLInputElement).value;
    this.commitText(text, parseTime(text, this.periodLabels()));
  }

  protected handleFocus(event: FocusEvent): void {
    if (!this.segmented || !this.elementRef.nativeElement.value) {
      return;
    }
    const kinds = segmentKinds(this.format());
    // Back from the field after this one (Shift+Tab): the last segment, as <input type="time"> does.
    const from = event.relatedTarget as Node | null;
    const backwards = !!from && !!(from.compareDocumentPosition(this.elementRef.nativeElement) & Node.DOCUMENT_POSITION_PRECEDING)
      && !this.picker()?.getOverlayHost()?.contains(from);
    this.selectSegment(backwards ? kinds[kinds.length - 1] : kinds[0]);
  }

  protected handleMouseup(): void {
    const element = this.elementRef.nativeElement;
    if (!this.segmented || !element.value || this.hasRangeSelected()) {
      return;
    }
    const segments = this.currentSegments();
    const { ranges } = this.render(segments);
    this.selectSegment(segmentAt(ranges, element.selectionStart ?? 0));
  }

  protected handleBlur(event: FocusEvent): void {
    this.activeSegment = null;
    this.pendingDigits = '';
    const value = this.value();
    if (value && this.dateToTime(value)) {
      this.formatValue(value);
    }
    const picker = this.picker();
    if (picker?.followsInput()) {
      // Leaving for another field closes the popup; into the popup or the toggle, it stays open.
      const next = event.relatedTarget as Node | null;
      const inside = (element: Element | null) => !!next && !!element && element.contains(next);
      if (next && !inside(picker.getOverlayHost()) && !inside(this.getOverlayOrigin().nativeElement)) {
        picker.close();
      }
    }
    if (!picker?.isOpen()) {
      this.onTouched?.();
    }
  }

  protected handleKeydown(event: KeyboardEvent): void {
    if (this.disabled()) {
      return;
    }
    const picker = this.picker();
    const arrow = event.key === 'ArrowDown' || event.key === 'ArrowUp';
    if (picker && event.altKey && arrow && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      if (event.key === 'ArrowDown') {
        picker.open();
      } else {
        picker.close();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
      return;
    }
    if (picker?.isOpen() && event.key === 'Enter') {
      event.preventDefault();
      picker.close();
      return;
    }
    if (!this.segmented) {
      if (picker && arrow && !event.shiftKey && !picker.isOpen()) {
        event.preventDefault();
        picker.open();
      }
      return;
    }
    this.handleSegmentKey(event);
  }

  // ------------------------------------------------------------ segments

  private handleSegmentKey(event: KeyboardEvent): void {
    const element = this.elementRef.nativeElement;
    const picker = this.picker();
    const format = this.format();
    const kinds = segmentKinds(format);
    const empty = !element.value;
    const segments = this.currentSegments();
    const active = this.activeSegment ?? (empty ? kinds[0] : segmentAt(this.render(segments).ranges, element.selectionStart ?? 0));
    const index = kinds.indexOf(active);
    const key = event.key;

    const move = (to: number) => {
      event.preventDefault();
      this.pendingDigits = '';
      this.update(segments, kinds[Math.max(0, Math.min(kinds.length - 1, to))]);
    };

    switch (key) {
      case 'Tab':
        if (empty) {
          return;
        }
        if (event.shiftKey ? index > 0 : index < kinds.length - 1) {
          move(index + (event.shiftKey ? -1 : 1));
        } else if (!event.shiftKey && picker?.followsInput()) {
          // After the last segment, into the open popup.
          event.preventDefault();
          picker.focusPanel();
        }
        return;
      case 'ArrowLeft':
      case 'ArrowRight':
        if (!empty) {
          move(index + (key === 'ArrowRight' ? 1 : -1));
        }
        return;
      case 'Home':
      case 'End':
        if (!empty) {
          move(key === 'Home' ? 0 : kinds.length - 1);
        }
        return;
      case 'ArrowUp':
      case 'ArrowDown': {
        event.preventDefault();
        this.pendingDigits = '';
        const start = this.startTime();
        if (empty) {
          this.update(timeToSegments(start, format), kinds[0]);
          return;
        }
        const delta = key === 'ArrowUp' ? 1 : -1;
        this.update(stepSegment(segments, active, delta, format, this.minuteStep(), this.minTime(), this.maxTime(), start), active);
        return;
      }
      case 'Backspace':
      case 'Delete': {
        if (empty) {
          return;
        }
        event.preventDefault();
        if (this.pendingDigits || segments[active] !== null) {
          this.pendingDigits = '';
          this.update({ ...segments, [active]: null }, active);
        } else if (key === 'Backspace' && index > 0) {
          this.update(segments, kinds[index - 1]);
        }
        return;
      }
    }

    if (key.length !== 1) {
      return;
    }
    // Every other character is handled here: the text keeps its shape.
    event.preventDefault();
    if (/\d/.test(key)) {
      if (active === 'period') {
        return;
      }
      const typed = typeDigit(empty ? EMPTY_SEGMENTS : segments, active, this.pendingDigits, parseInt(key, 10), format);
      this.pendingDigits = typed.pending;
      this.update(typed.segments, typed.advance && index < kinds.length - 1 ? kinds[index + 1] : active);
      return;
    }
    const period = format === '12h' ? this.periodFromKey(key) : null;
    if (period) {
      this.pendingDigits = '';
      this.update({ ...(empty ? EMPTY_SEGMENTS : segments), period }, 'period');
      return;
    }
    // A separator moves on to the next segment.
    if (/[:hH.\s]/.test(key) && !empty && active !== 'period' && (segments[active] !== null || this.pendingDigits)) {
      move(index + 1);
    }
  }

  /** The segments of the text; text of another shape (pasted, typed on a touch screen) is read as a time. */
  private currentSegments(): Segments {
    const format = this.format();
    const text = this.elementRef.nativeElement.value;
    const read = readSegments(text, format, this.periodLabels());
    if (read) {
      return read;
    }
    const time = parseTime(text, this.periodLabels()) ?? this.dateToTime(this.value());
    return time ? timeToSegments(time, format) : EMPTY_SEGMENTS;
  }

  private render(segments: Segments) {
    const pending = this.activeSegment && this.pendingDigits ? { kind: this.activeSegment, digits: this.pendingDigits } : null;
    return renderSegments(segments, this.format(), this.periodLabels(), pending);
  }

  /** Writes the segments, selects the active one and updates the value. */
  private update(segments: Segments, active: SegmentKind): void {
    const element = this.elementRef.nativeElement;
    this.activeSegment = active;
    if (isEmptySegments(segments) && !this.pendingDigits) {
      element.value = '';
      this.activeSegment = null;
      this.commitText('', null);
      return;
    }
    const { text, ranges } = this.render(segments);
    element.value = text;
    const range = ranges.find(r => r.kind === active)!;
    element.setSelectionRange(range.start, range.end);
    this.commitText(text, segmentsToTime(segments, this.format()), active);
  }

  private selectSegment(kind: SegmentKind): void {
    this.pendingDigits = '';
    const segments = this.currentSegments();
    if (isEmptySegments(segments)) {
      return;
    }
    this.update(segments, kind);
  }

  private hasRangeSelected(): boolean {
    const element = this.elementRef.nativeElement;
    const { ranges } = this.render(this.currentSegments());
    const start = element.selectionStart ?? 0;
    const end = element.selectionEnd ?? 0;
    // A selection over more than one segment (drag, double click on the whole text) is kept.
    return end - start > 0 && !ranges.some(r => r.start === start && r.end === end);
  }

  private periodFromKey(key: string): 'am' | 'pm' | null {
    const lower = key.toLowerCase();
    const { am, pm } = this.periodLabels();
    const amFirst = am.trim()[0]?.toLowerCase();
    const pmFirst = pm.trim()[0]?.toLowerCase();
    if (lower === 'a' || (lower === amFirst && amFirst !== pmFirst)) {
      return 'am';
    }
    if (lower === 'p' || (lower === pmFirst && amFirst !== pmFirst)) {
      return 'pm';
    }
    return null;
  }

  /** Where the arrows start in an empty field: the value, else now, inside the bounds and on the step. */
  private startTime(): TimeValue {
    const now = new Date();
    const time = this.dateToTime(this.value()) ?? { hours: now.getHours(), minutes: now.getMinutes() };
    return clampTime(time, this.minTime(), this.maxTime(), this.minuteStep());
  }

  /** Updates the value from the text, and the open popup with it. */
  private commitText(text: string, time: TimeValue | null, segment?: SegmentKind): void {
    if (!text.trim()) {
      this.assign(null, true);
    } else if (time) {
      if (!sameTime(time, this.dateToTime(this.value()))) {
        this.assign(this.timeToDate(time), true);
      } else {
        this.refreshValidity();
      }
    } else {
      // Not a time (yet): the value is cleared and the parse error raised.
      this.assign(null, true);
      this.refreshValidity();
    }
    const view: TimePickerView | null = segment === 'hour' ? 'hours' : segment === 'minute' ? 'minutes' : null;
    this.picker()?.syncFromInput(time, view);
  }

  private readonly handleClick = (event: Event) => {
    const picker = this.picker();
    if (!picker || this.disabled() || !this.openOnClick()) {
      return;
    }
    const target = _getEventTarget(event) as Node | null;
    const overlayHost = picker.getOverlayHost();
    if (!target || !overlayHost || !overlayHost.contains(target)) {
      picker.open();
    }
  };

  // ------------------------------------------------------------ helpers

  private assign(value: D | null, propagate: boolean): void {
    if (propagate) {
      this.onChange?.(value);
    }
    this.value.set(value);
  }

  private refreshValidity(): void {
    const valid = this.hasValidText() || !this.elementRef.nativeElement.value.trim();
    if (valid !== this.lastValueValid) {
      this.lastValueValid = valid;
    }
    this.validatorOnChange?.();
  }

  private hasValidText(): boolean {
    return parseTime(this.elementRef.nativeElement.value, this.periodLabels()) !== null;
  }

  private formatValue(value: D | null): void {
    const time = this.dateToTime(value);
    this.elementRef.nativeElement.value = time ? formatTime(time, this.format(), this.periodLabels()) : '';
  }

  private dateToTime(value: D | null): TimeValue | null {
    const adapter = this.dateAdapter;
    const date = adapter.getValidDateOrNull(adapter.deserialize(value));
    return date ? { hours: adapter.getHours(date), minutes: adapter.getMinutes(date) } : null;
  }

  private timeToDate(time: TimeValue): D {
    const adapter = this.dateAdapter;
    const base = adapter.getValidDateOrNull(this.lastValidDate ?? this.value()) ?? adapter.today();
    return adapter.setTime(base, time.hours, time.minutes, 0);
  }

  private toTime(value: D | string | null): TimeValue | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    if (typeof value === 'string') {
      const parsed = parseTime(value);
      if (parsed) {
        return parsed;
      }
    }
    return this.dateToTime(value as D);
  }

}
