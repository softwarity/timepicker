import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
  afterNextRender,
} from '@angular/core';
import {
  PeriodLabels,
  TimePickerFormat,
  TimePickerView,
  TimeValue,
  from12h,
  isHourAvailable,
  isMinuteAvailable,
  pad2,
  periodOf,
  to12h,
} from './time-utils';
import { FocusMonitor, InputModalityDetector } from '@angular/cdk/a11y';

/** Geometry of the dial, in the 256 × 256 units of its view box (Material Design 3 measures). */
const SIZE = 256;
const CENTER = SIZE / 2;
const OUTER_RADIUS = 101;
const INNER_RADIUS = 69;
/** Below this distance from the center, a 24-hour dial picks on the inner ring. */
const RING_THRESHOLD = (OUTER_RADIUS + INNER_RADIUS) / 2;
const HANDLE_RADIUS = 24;
const CENTER_DOT_RADIUS = 4;
const ANIMATION_MS = 200;

interface DialLabel {
  /** Hours (0 – 23) or minutes (0 – 59) this label stands for. */
  value: number;
  text: string;
  x: number;
  y: number;
  disabled: boolean;
}

let nextId = 0;

/**
 * The clock face of the time picker: drag or tap the handle to choose hours, then minutes.
 * Internal: used by the picker panel.
 */
@Component({
  selector: 'time-picker-clock-dial',
  templateUrl: './clock-dial.html',
  styleUrl: './clock-dial.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'class': 'time-picker-clock-dial',
  },
})
export class ClockDial {
  readonly time = input.required<TimeValue>();
  readonly view = input<TimePickerView>('hours');
  readonly format = input<TimePickerFormat>('12h');
  readonly min = input<TimeValue | null>(null);
  readonly max = input<TimeValue | null>(null);
  /** Minute step. */
  readonly step = input(1);
  readonly periodLabels = input<PeriodLabels>({ am: 'AM', pm: 'PM' });
  readonly hourLabel = input('Hour');
  readonly minuteLabel = input('Minute');

  /** The time chosen on the dial. */
  readonly timeChange = output<TimeValue>();
  /** An hour was picked and the pointer released: time to move on to the minutes. */
  readonly hourPicked = output<void>();

  protected readonly size = SIZE;
  protected readonly center = CENTER;
  protected readonly handleRadius = HANDLE_RADIUS;
  protected readonly centerDotRadius = CENTER_DOT_RADIUS;
  protected readonly layers = [false, true];
  protected readonly clipId = `time-picker-dial-clip-${nextId++}`;

  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private readonly destroyRef = inject(DestroyRef);
  private readonly focusMonitor = inject(FocusMonitor);
  private readonly modality = inject(InputModalityDetector);

  /** Angle (degrees, cumulative) and length of the hand as drawn, animated toward the value. */
  private readonly angle = signal(0);
  private readonly radius = signal(OUTER_RADIUS);
  private animationFrame = 0;
  private dragging = false;
  private moved = false;
  private startPoint: { x: number; y: number } | null = null;

  protected readonly is24h = computed(() => this.format() === '24h');

  protected readonly hourLabels = computed<DialLabel[]>(() => {
    const min = this.min();
    const max = this.max();
    const step = this.step();
    const period = periodOf(this.time().hours);
    return Array.from({ length: 12 }, (_, i) => {
      const value = this.is24h() ? i : from12h(i === 0 ? 12 : i, period);
      const text = this.is24h() ? (i === 0 ? '00' : `${i}`) : `${i === 0 ? 12 : i}`;
      return this.label(value, text, i * 30, OUTER_RADIUS, !isHourAvailable(value, min, max, step));
    });
  });

  protected readonly innerHourLabels = computed<DialLabel[]>(() => {
    if (!this.is24h()) {
      return [];
    }
    const min = this.min();
    const max = this.max();
    const step = this.step();
    return Array.from({ length: 12 }, (_, i) =>
      this.label(i + 12, `${i + 12}`, i * 30, INNER_RADIUS, !isHourAvailable(i + 12, min, max, step)));
  });

  protected readonly minuteLabels = computed<DialLabel[]>(() => {
    const min = this.min();
    const max = this.max();
    const step = this.step();
    const hour = this.time().hours;
    return Array.from({ length: 12 }, (_, i) =>
      this.label(i * 5, pad2(i * 5), i * 30, OUTER_RADIUS, !isMinuteAvailable(hour, i * 5, min, max, step)));
  });

  /** Center of the handle. */
  protected readonly handle = computed(() => {
    const rad = (this.angle() * Math.PI) / 180;
    const r = this.radius();
    return { x: CENTER + r * Math.sin(rad), y: CENTER - r * Math.cos(rad) };
  });

  /** A minute between two labels gets a dot in the handle. */
  protected readonly showHandleDot = computed(() => this.view() === 'minutes' && this.time().minutes % 5 !== 0);

  protected readonly ariaLabel = computed(() => (this.view() === 'hours' ? this.hourLabel() : this.minuteLabel()));

  protected readonly ariaValueNow = computed(() => (this.view() === 'hours' ? this.time().hours : this.time().minutes));

  protected readonly ariaValueText = computed(() => {
    const { hours, minutes } = this.time();
    if (this.view() === 'minutes') {
      return pad2(minutes);
    }
    if (this.is24h()) {
      return pad2(hours);
    }
    const labels = this.periodLabels();
    return `${to12h(hours)} ${periodOf(hours) === 'am' ? labels.am : labels.pm}`;
  });

  constructor() {
    let first = true;
    effect(() => {
      const target = this.target(this.time(), this.view());
      untracked(() => {
        if (first || this.dragging || this.reducedMotion()) {
          this.jumpTo(target.angle, target.radius);
        } else {
          this.animateTo(target.angle, target.radius);
        }
        first = false;
      });
    });
    this.destroyRef.onDestroy(() => cancelAnimationFrame(this.animationFrame));
    // The focus ring shows for the keyboard only (cdk-keyboard-focused).
    afterNextRender(() => this.focusMonitor.monitor(this.focusTarget()));
    this.destroyRef.onDestroy(() => this.focusMonitor.stopMonitoring(this.focusTarget()));
  }

  /** The SVG takes the focus; the CDK types it as an HTML element. */
  private focusTarget(): HTMLElement {
    return this.svg().nativeElement as unknown as HTMLElement;
  }

  /** Focuses the dial; the ring shows only if the keyboard was the last input used. */
  focus(): void {
    const origin = this.modality.mostRecentModality === 'keyboard' ? 'keyboard' : 'program';
    this.focusMonitor.focusVia(this.focusTarget(), origin, { preventScroll: true });
  }

  // ---------------------------------------------------------------- pointer

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    this.focusMonitor.focusVia(this.focusTarget(), 'mouse', { preventScroll: true });
    this.svg().nativeElement.setPointerCapture?.(event.pointerId);
    this.dragging = true;
    this.moved = false;
    this.startPoint = { x: event.clientX, y: event.clientY };
    // A tap lands on the labels; the hand only follows every minute once dragged.
    this.pick(event, false);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.dragging) {
      return;
    }
    if (!this.moved && this.startPoint) {
      const dx = event.clientX - this.startPoint.x;
      const dy = event.clientY - this.startPoint.y;
      if (dx * dx + dy * dy < 16) {
        return;
      }
    }
    this.moved = true;
    this.pick(event, true);
  }

  protected onPointerUp(event: PointerEvent): void {
    if (!this.dragging) {
      return;
    }
    this.dragging = false;
    this.svg().nativeElement.releasePointerCapture?.(event.pointerId);
    if (this.view() === 'hours') {
      this.hourPicked.emit();
    }
  }

  protected onPointerCancel(): void {
    this.dragging = false;
  }

  private pick(event: PointerEvent, fine: boolean): void {
    const rect = this.svg().nativeElement.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    const x = ((event.clientX - rect.left) * SIZE) / rect.width - CENTER;
    const y = ((event.clientY - rect.top) * SIZE) / rect.height - CENTER;
    const degrees = (Math.atan2(x, -y) * 180) / Math.PI;
    const angle = (degrees + 360) % 360;
    const distance = Math.hypot(x, y);
    const time = this.time();
    let next: TimeValue;

    if (this.view() === 'hours') {
      const index = Math.round(angle / 30) % 12;
      let hours: number;
      if (this.is24h()) {
        hours = distance < RING_THRESHOLD ? index + 12 : index;
      } else {
        hours = from12h(index === 0 ? 12 : index, periodOf(time.hours));
      }
      if (!isHourAvailable(hours, this.min(), this.max(), this.step())) {
        return;
      }
      next = { hours, minutes: time.minutes };
    } else {
      const step = this.step();
      // A tap snaps to the labels (every 5 minutes), a drag to the minute step.
      const snap = fine ? step : Math.max(step, 5);
      let minutes = Math.round(angle / 6 / snap) * snap;
      if (minutes >= 60) {
        minutes = 0;
      }
      if (!isMinuteAvailable(time.hours, minutes, this.min(), this.max(), step)) {
        return;
      }
      next = { hours: time.hours, minutes };
    }

    if (next.hours !== time.hours || next.minutes !== time.minutes) {
      this.timeChange.emit(next);
    }
  }

  // ---------------------------------------------------------------- keyboard

  protected onKeydown(event: KeyboardEvent): void {
    let delta = 0;
    let absolute: 'first' | 'last' | null = null;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowRight':
        delta = 1;
        break;
      case 'ArrowDown':
      case 'ArrowLeft':
        delta = -1;
        break;
      case 'PageUp':
        delta = this.view() === 'hours' ? 3 : 5;
        break;
      case 'PageDown':
        delta = this.view() === 'hours' ? -3 : -5;
        break;
      case 'Home':
        absolute = 'first';
        break;
      case 'End':
        absolute = 'last';
        break;
      default:
        return;
    }
    event.preventDefault();
    const next = absolute ? this.edgeValue(absolute) : this.stepValue(delta);
    if (next && (next.hours !== this.time().hours || next.minutes !== this.time().minutes)) {
      this.timeChange.emit(next);
    }
  }

  /** Every value the dial can reach, in order, for the current view. */
  private candidates(): TimeValue[] {
    const time = this.time();
    const min = this.min();
    const max = this.max();
    const step = this.step();
    if (this.view() === 'hours') {
      const hours = this.is24h()
        ? Array.from({ length: 24 }, (_, h) => h)
        : Array.from({ length: 12 }, (_, i) => from12h(i + 1, periodOf(time.hours)));
      return hours
        .filter(h => isHourAvailable(h, min, max, step))
        .map(h => ({ hours: h, minutes: time.minutes }));
    }
    const out: TimeValue[] = [];
    for (let m = 0; m < 60; m++) {
      if (isMinuteAvailable(time.hours, m, min, max, step)) {
        out.push({ hours: time.hours, minutes: m });
      }
    }
    return out;
  }

  private stepValue(delta: number): TimeValue | null {
    const list = this.candidates();
    if (!list.length) {
      return null;
    }
    const time = this.time();
    const key = (t: TimeValue) => (this.view() === 'hours' ? t.hours : t.minutes);
    const current = key(time);
    let index = list.findIndex(t => key(t) === current);
    if (index < 0) {
      // Off the step (or out of bounds): the first move lands on the nearest value that way.
      if (delta > 0) {
        const after = list.findIndex(t => key(t) > current);
        index = (after < 0 ? 0 : after) - 1;
      } else {
        const before = list.filter(t => key(t) < current).length - 1;
        index = (before < 0 ? list.length - 1 : before) + 1;
      }
    }
    const next = (((index + delta) % list.length) + list.length) % list.length;
    return list[next];
  }

  private edgeValue(edge: 'first' | 'last'): TimeValue | null {
    const list = this.candidates();
    return list.length ? list[edge === 'first' ? 0 : list.length - 1] : null;
  }

  // ---------------------------------------------------------------- drawing

  private label(value: number, text: string, angle: number, radius: number, disabled: boolean): DialLabel {
    const rad = (angle * Math.PI) / 180;
    return {
      value,
      text,
      x: round(CENTER + radius * Math.sin(rad)),
      y: round(CENTER - radius * Math.cos(rad)),
      disabled,
    };
  }

  private target(time: TimeValue, view: TimePickerView): { angle: number; radius: number } {
    if (view === 'minutes') {
      return { angle: time.minutes * 6, radius: OUTER_RADIUS };
    }
    const inner = this.format() === '24h' && time.hours >= 12;
    return { angle: (time.hours % 12) * 30, radius: inner ? INNER_RADIUS : OUTER_RADIUS };
  }

  /** The hand turns the short way round: from 350° to 10° it passes through 0°. */
  private nearest(current: number, target: number): number {
    const delta = ((((target - current) % 360) + 540) % 360) - 180;
    return current + delta;
  }

  private jumpTo(angle: number, radius: number): void {
    cancelAnimationFrame(this.animationFrame);
    this.angle.set(this.nearest(this.angle(), angle));
    this.radius.set(radius);
  }

  private animateTo(angle: number, radius: number): void {
    cancelAnimationFrame(this.animationFrame);
    const fromAngle = this.angle();
    const toAngle = this.nearest(fromAngle, angle);
    const fromRadius = this.radius();
    if (fromAngle === toAngle && fromRadius === radius) {
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ANIMATION_MS);
      const k = easeStandard(t);
      this.angle.set(fromAngle + (toAngle - fromAngle) * k);
      this.radius.set(fromRadius + (radius - fromRadius) * k);
      if (t < 1) {
        this.animationFrame = requestAnimationFrame(tick);
      }
    };
    this.animationFrame = requestAnimationFrame(tick);
  }

  private reducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Material Design 3 standard easing, cubic-bezier(0.2, 0, 0, 1). */
function easeStandard(t: number): number {
  // Solve the bezier for x = t by bisection, then return y.
  const x1 = 0.2, y1 = 0, x2 = 0, y2 = 1;
  const bezier = (p1: number, p2: number, s: number) => 3 * p1 * s * (1 - s) ** 2 + 3 * p2 * s * s * (1 - s) + s ** 3;
  let lo = 0, hi = 1, s = t;
  for (let i = 0; i < 20; i++) {
    s = (lo + hi) / 2;
    if (bezier(x1, x2, s) < t) {
      lo = s;
    } else {
      hi = s;
    }
  }
  return bezier(y1, y2, s);
}
