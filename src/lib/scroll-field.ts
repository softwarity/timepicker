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
} from '@angular/core';

/** One value of a scroll field. */
export interface ScrollFieldOption {
  value: number;
  label: string;
  disabled: boolean;
}

/** Distance between two values, in pixels: the neighbors of the value stay half visible. */
const PITCH = 60;
/** Movement (px) below which a press is a tap, not a drag. */
const DRAG_THRESHOLD = 4;
const SNAP_DURATION = 200;

function mod(value: number, n: number): number {
  return ((value % n) + n) % n;
}

/**
 * A wheel of values that loops, as in the M3 Expressive scroll time picker: swipe or scroll it,
 * tap the value above or below, or use the arrow keys. Internal: used by the time picker panel.
 */
@Component({
  selector: 'time-picker-scroll-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'class': 'time-picker-scroll-field',
    'role': 'spinbutton',
    'tabindex': '0',
    '[attr.aria-label]': 'label()',
    '[attr.aria-valuenow]': 'selectedValue()',
    '[attr.aria-valuetext]': 'selectedLabel()',
    '[attr.aria-valuemin]': 'options()[0]?.value',
    '[attr.aria-valuemax]': 'options()[options().length - 1]?.value',
    '(keydown)': 'onKeydown($event)',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'onPointerUp($event)',
    '(wheel)': 'onWheel($event)',
  },
  template: `
    @for (item of items(); track item.key) {
      <span class="time-picker-scroll-item" aria-hidden="true"
        [class.selected]="item.selected"
        [class.disabled]="item.disabled"
        [style.transform]="'translateY(' + item.offset + 'px)'">{{ item.label }}</span>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      overflow: hidden;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      cursor: grab;
      outline: none;
    }

    .time-picker-scroll-item {
      position: absolute;
      inset-inline: 0;
      top: 50%;
      height: ${PITCH}px;
      margin-top: -${PITCH / 2}px;
      line-height: ${PITCH}px;
      text-align: center;
      color: var(--_tp-scroll-unselected-color);
      transition: color 150ms linear;
      pointer-events: none;

      &.selected {
        color: var(--_tp-scroll-selected-color);
      }

      &.disabled {
        opacity: 0.38;
      }
    }
  `,
})
export class ScrollField {
  readonly options = input.required<ScrollFieldOption[]>();
  /** Index of the selected option. */
  readonly selectedIndex = input.required<number>();
  readonly label = input<string | null>(null);
  /** Options moved by PageUp / PageDown. */
  readonly pageStep = input(5);
  /** The user settled on another option: its index. */
  readonly indexChange = output<number>();

  /** Position of the wheel, in options: unbounded, so the wheel can loop. */
  private readonly position = signal(0);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly selectedValue = computed(() => this.options()[this.selectedIndex()]?.value ?? null);
  protected readonly selectedLabel = computed(() => this.options()[this.selectedIndex()]?.label ?? null);

  protected readonly items = computed(() => {
    const options = this.options();
    const n = options.length;
    if (!n) {
      return [];
    }
    const position = this.position();
    const center = Math.round(position);
    const items = [];
    for (let key = Math.floor(position) - 2; key <= Math.floor(position) + 3; key++) {
      const option = options[mod(key, n)];
      items.push({
        key,
        label: option.label,
        disabled: option.disabled,
        selected: key === center,
        offset: (key - position) * PITCH,
      });
    }
    return items;
  });

  private animation: number | null = null;
  private fallback: ReturnType<typeof setTimeout> | null = null;
  private placed = false;
  /** Where the running animation goes. */
  private target: number | null = null;
  private drag: { pointerId: number; startY: number; startPosition: number; moved: boolean; lastY: number; lastTime: number; velocity: number } | null = null;
  private wheelTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Follow the selection set from outside (AM/PM, bounds), along the shortest way round.
    effect(() => {
      const index = this.selectedIndex();
      const n = this.options().length;
      untracked(() => {
        if (!n || this.drag) {
          return;
        }
        if (!this.placed) {
          // First value: shown in place, without spinning to it.
          this.placed = true;
          this.position.set(index);
          return;
        }
        const current = this.target ?? this.position();
        if (mod(Math.round(current), n) === index && (this.target !== null || current === Math.round(current))) {
          return;
        }
        const base = Math.round(current);
        let target = base + mod(index - base, n);
        if (target - current > n / 2) {
          target -= n;
        }
        this.animateTo(target, false);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.stopAnimation();
      if (this.wheelTimer) {
        clearTimeout(this.wheelTimer);
      }
    });
  }

  focus(): void {
    this.host.nativeElement.focus();
  }

  // ------------------------------------------------------------ keyboard

  protected onKeydown(event: KeyboardEvent): void {
    const n = this.options().length;
    let delta = 0;
    switch (event.key) {
      case 'ArrowUp': delta = 1; break;
      case 'ArrowDown': delta = -1; break;
      case 'PageUp': delta = this.pageStep(); break;
      case 'PageDown': delta = -this.pageStep(); break;
      case 'Home': delta = -this.selectedIndex(); break;
      case 'End': delta = n - 1 - this.selectedIndex(); break;
      default: return;
    }
    event.preventDefault();
    this.animateTo(Math.round(this.target ?? this.position()) + delta, true);
  }

  // ------------------------------------------------------------ pointer

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    this.stopAnimation();
    this.host.nativeElement.focus({ preventScroll: true });
    try {
      this.host.nativeElement.setPointerCapture?.(event.pointerId);
    } catch {
      // A pointer the browser does not track (synthetic event): the drag works without capture.
    }
    this.drag = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startPosition: this.position(),
      moved: false,
      lastY: event.clientY,
      lastTime: event.timeStamp,
      velocity: 0,
    };
    event.preventDefault();
  }

  protected onPointerMove(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.abs(dy) < DRAG_THRESHOLD) {
      return;
    }
    drag.moved = true;
    const dt = Math.max(1, event.timeStamp - drag.lastTime);
    drag.velocity = (event.clientY - drag.lastY) / dt;
    drag.lastY = event.clientY;
    drag.lastTime = event.timeStamp;
    // Dragging up brings the next values in from below.
    this.position.set(drag.startPosition - dy / PITCH);
  }

  protected onPointerUp(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    this.drag = null;
    if (this.host.nativeElement.hasPointerCapture?.(event.pointerId)) {
      this.host.nativeElement.releasePointerCapture(event.pointerId);
    }
    if (!drag.moved) {
      // A tap on the value above or below moves to it.
      const rect = this.host.nativeElement.getBoundingClientRect();
      const steps = Math.round((event.clientY - (rect.top + rect.height / 2)) / PITCH);
      this.animateTo(Math.round(this.position()) + steps, true);
      return;
    }
    // A flick carries on a little, in proportion to its speed; not after a pause.
    const velocity = event.timeStamp - drag.lastTime > 80 ? 0 : drag.velocity;
    const fling = -velocity * 150 / PITCH;
    this.animateTo(Math.round(this.position() + fling), true);
  }

  protected onWheel(event: WheelEvent): void {
    event.preventDefault();
    const pixels = event.deltaMode === 1 ? event.deltaY * PITCH / 3 : event.deltaY;
    this.stopAnimation();
    this.position.update(p => p + pixels / PITCH);
    if (this.wheelTimer) {
      clearTimeout(this.wheelTimer);
    }
    this.wheelTimer = setTimeout(() => {
      this.wheelTimer = null;
      this.animateTo(Math.round(this.position()), true);
    }, 120);
  }

  // ------------------------------------------------------------ animation

  /** Moves the wheel to `target`; with `notify`, tells the panel at once, so the value follows the keys. */
  private animateTo(target: number, notify: boolean): void {
    this.stopAnimation();
    const n = this.options().length;
    if (notify && n) {
      const index = mod(target, n);
      if (index !== this.selectedIndex()) {
        this.target = target;
        this.indexChange.emit(index);
      }
    }
    const from = this.position();
    const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (from === target || reduceMotion || typeof requestAnimationFrame !== 'function') {
      this.position.set(target);
      this.target = null;
      return;
    }
    this.target = target;
    const start = performance.now();
    const done = () => {
      this.stopAnimation();
      this.position.set(target);
    };
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / SNAP_DURATION);
      // Decelerates into place.
      const eased = 1 - Math.pow(1 - t, 3);
      this.position.set(from + (target - from) * eased);
      if (t < 1) {
        this.animation = requestAnimationFrame(step);
      } else {
        done();
      }
    };
    this.animation = requestAnimationFrame(step);
    // Frames do not run in a hidden page: land anyway.
    this.fallback = setTimeout(done, SNAP_DURATION + 50);
  }

  private stopAnimation(): void {
    if (this.animation !== null) {
      cancelAnimationFrame(this.animation);
      this.animation = null;
    }
    if (this.fallback !== null) {
      clearTimeout(this.fallback);
      this.fallback = null;
    }
    this.target = null;
  }
}
