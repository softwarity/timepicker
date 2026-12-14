import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  LOCALE_ID,
  OnDestroy,
  TemplateRef,
  ViewContainerRef,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Directionality } from '@angular/cdk/bidi';
import {
  FlexibleConnectedPositionStrategy,
  OverlayRef,
  createFlexibleConnectedPositionStrategy,
  createGlobalPositionStrategy,
  createOverlayRef,
  createRepositionScrollStrategy,
  createBlockScrollStrategy,
} from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import { _getEventTarget, _getFocusedElementPierceShadowDom } from '@angular/cdk/platform';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { Subscription, map, startWith } from 'rxjs';
import { TimePickerIntl } from './time-picker-intl';
import { localeString, panelTexts } from './time-picker-common';
import { TIME_PICKER_DEFAULT_OPTIONS } from './time-picker-options';
import { TimePickerPanel, TimePickerPanelTexts } from './time-picker-panel';
import {
  PeriodLabels,
  TimePickerFormat,
  TimePickerMode,
  TimePickerOrientation,
  TimePickerVariant,
  TimePickerView,
  TimePickerActionsPosition,
  TimeValue,
  clampTime,
  localeFormat,
  localePeriodLabels,
  parseInterval,
} from './time-utils';

/** Event emitted when the user confirms a time. */
export interface TimePickerSelected<D> {
  value: D;
  source: TimePicker<D>;
}

/** What the picker needs from the input it is attached to. */
export interface TimePickerConnectedInput<D> {
  /** Current value of the input, as a time of day. */
  getTime(): TimeValue | null;
  getMinTime(): TimeValue | null;
  getMaxTime(): TimeValue | null;
  /** Element the popup is placed against. */
  getOverlayOrigin(): ElementRef<HTMLElement>;
  /** Id of the label of the form field, if any. */
  getLabelId(): string | null;
  /** The picker confirmed a time. Returns the value written in the input. */
  timePickerValueAssigned(time: TimeValue): D;
  focus(): void;
  /** Whether the input has the focus. */
  hasFocus(): boolean;
  disabled(): boolean;
}

let nextId = 0;

/**
 * A Material Design 3 time picker: a clock dial, scroll wheels and a keyboard input, in a popup or a dialog.
 * Connect it to an input with `[timePicker]` and open it with a `time-picker-toggle`,
 * the way `mat-timepicker` is used.
 *
 * ```html
 * <mat-form-field>
 *   <mat-label>Meeting</mat-label>
 *   <input matInput [timePicker]="picker" [(ngModel)]="time">
 *   <time-picker-toggle matIconSuffix [for]="picker" />
 *   <time-picker #picker />
 * </mat-form-field>
 * ```
 */
@Component({
  selector: 'time-picker',
  exportAs: 'timePicker',
  imports: [TimePickerPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'style': 'display: none' },
  template: `
    <ng-template #panelTemplate>
      <time-picker-panel
        [class]="panelClass()"
        [panelId]="panelId"
        [initialTime]="initialTime()"
        [format]="resolvedFormat()"
        [initialMode]="mode()"
        [activeView]="activeView()"
        [autoFocus]="autoFocus()"
        [variant]="variant()"
        [orientation]="resolvedOrientation()"
        [min]="openMin()"
        [max]="openMax()"
        [step]="minuteStep()"
        [autoSwitchToMinutes]="autoSwitchToMinutes()"
        [hideModeToggle]="hideModeToggle()"
        [actionsOnTop]="actionsOnTop()"
        [headline]="headline()"
        [ariaLabel]="ariaLabel()"
        [ariaLabelledby]="resolvedAriaLabelledby()"
        [periodLabels]="periodLabels()"
        [texts]="texts()"
        (confirmed)="confirm($event)"
        (cancelled)="close()"
        (layoutChanged)="updatePosition()" />
    </ng-template>
  `,
})
export class TimePicker<D> implements OnDestroy {
  private readonly defaults = inject(TIME_PICKER_DEFAULT_OPTIONS, { optional: true }) ?? {};
  private readonly intl = inject(TimePickerIntl);
  private readonly injector = inject(Injector);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly dir = inject(Directionality, { optional: true });
  private readonly locale = inject(MAT_DATE_LOCALE, { optional: true }) ?? inject(LOCALE_ID);

  /** `12h` (with AM/PM), `24h`, or `auto` to follow the locale. */
  readonly format = input<TimePickerFormat | 'auto'>(this.defaults.format ?? 'auto');
  /** Mode the picker opens in: the clock `dial`, the keyboard `input`, or the `scroll` fields. */
  readonly mode = input<TimePickerMode>(this.defaults.mode ?? 'dial');
  /** `baseline` (Material Design 3) or `expressive` (M3 Expressive). */
  readonly variant = input<TimePickerVariant>(this.defaults.variant ?? 'baseline');
  /** `vertical`, `horizontal` (dial beside the time), or `auto`: horizontal on a short landscape screen. */
  readonly orientation = input<TimePickerOrientation | 'auto'>(this.defaults.orientation ?? 'auto');
  /** Open as a centered dialog over a scrim instead of a popup below the field. */
  readonly modal = input(this.defaults.modal ?? false, { transform: booleanAttribute });
  /** Minute step, written as `mat-timepicker` writes its interval: `15m`, `1h`, `30 min` or seconds. */
  readonly interval = input<number | string | null>(this.defaults.interval ?? null);
  /** Move on to the minutes once an hour is picked on the dial. */
  readonly autoSwitchToMinutes = input(this.defaults.autoSwitchToMinutes ?? true, { transform: booleanAttribute });
  /** Hide the button that switches to the keyboard input and back. */
  readonly hideModeToggle = input(this.defaults.hideModeToggle ?? false, { transform: booleanAttribute });
  /**
   * Where the popup puts the mode toggle, Cancel and OK: at the `bottom`, at the `top`, or `near` the field
   * (on top when the popup opens below the field, at the bottom when above). A dialog keeps them at the bottom.
   */
  readonly actionsPosition = input<TimePickerActionsPosition>(this.defaults.actionsPosition ?? 'bottom');
  /** Replaces the headline (`Select time` / `Enter time`). */
  readonly headline = input<string | null>(null);
  /** Accessible label of the panel. */
  readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });
  /** Id of the element labelling the panel; defaults to the label of the form field. */
  readonly ariaLabelledby = input<string | null>(null, { alias: 'aria-labelledby' });
  /** Classes added to the panel. */
  readonly panelClass = input<string | string[] | undefined>(undefined);

  /** Emits when the user confirms a time with OK. */
  readonly selected = output<TimePickerSelected<D>>();
  /** Emits when the picker opens. */
  readonly opened = output<void>();
  /** Emits when the picker closes, confirmed or not. */
  readonly closed = output<void>();

  /** Unique id of the panel. */
  readonly panelId = `time-picker-panel-${nextId++}`;

  private readonly openState = signal(false);
  /** Whether the picker is open. */
  readonly isOpen = this.openState.asReadonly();

  private readonly connectedInput = signal<TimePickerConnectedInput<D> | null>(null);
  /** Whether the picker cannot open, because its input is disabled. */
  readonly disabled = computed(() => !!this.connectedInput()?.disabled());

  private readonly panelTemplate = viewChild.required<TemplateRef<unknown>>('panelTemplate');
  private readonly panel = viewChild(TimePickerPanel);
  private overlayRef: OverlayRef | null = null;
  private portal: TemplatePortal | null = null;
  private overlaySubscriptions = new Subscription();

  /** State captured when the picker opens. */
  protected readonly initialTime = signal<TimeValue>({ hours: 0, minutes: 0 });
  protected readonly openMin = signal<TimeValue | null>(null);
  protected readonly openMax = signal<TimeValue | null>(null);
  protected readonly resolvedOrientation = signal<TimePickerOrientation>('vertical');
  /** Whether the panel takes the focus: not when the popup opens from the input, which keeps it. */
  protected readonly autoFocus = signal(true);
  /** Dial view following the segment edited in the input. */
  protected readonly activeView = signal<TimePickerView | null>(null);
  private openedAsDialog = false;
  /** How the picker is shown: a dialog, a popup above the field, or one below it. */
  private readonly placement = signal<'dialog' | 'above' | 'below'>('below');
  /** Whether the actions go on top of the panel, once `near` is resolved against the placement. */
  protected readonly actionsOnTop = computed(() => {
    const position = this.actionsPosition();
    const placement = this.placement();
    return placement !== 'dialog' && (position === 'top' || (position === 'near' && placement === 'below'));
  });
  /** Element that had the focus when the picker opened: it gets it back on close. */
  private focusedBeforeOpen: HTMLElement | null = null;

  /** Hour cycle in use, once `auto` is resolved against the locale. */
  readonly resolvedFormat = computed<TimePickerFormat>(() => {
    const format = this.format();
    return format === 'auto' ? localeFormat(this.localeString()) : format;
  });

  /** Minute step, from `interval`. */
  readonly minuteStep = computed(() => parseInterval(this.interval()));

  private readonly intlChanges = toSignal(this.intl.changes.pipe(startWith(null), map(() => ({}))), { requireSync: true });

  /** AM / PM labels: from the intl service, else from the locale. */
  readonly periodLabels = computed<PeriodLabels>(() => {
    this.intlChanges();
    const fromLocale = localePeriodLabels(this.localeString());
    return { am: this.intl.am ?? fromLocale.am, pm: this.intl.pm ?? fromLocale.pm };
  });

  protected readonly texts = computed<TimePickerPanelTexts>(() => {
    this.intlChanges();
    return panelTexts(this.intl);
  });

  protected readonly resolvedAriaLabelledby = computed(() => {
    if (this.ariaLabel()) {
      return null;
    }
    return this.ariaLabelledby() || this.connectedInput()?.getLabelId() || null;
  });

  /** Opens the picker. */
  open(): void {
    const connected = this.connectedInput();
    if (!connected) {
      throw new Error('time-picker: no input is connected. Bind one with <input [timePicker]="picker">.');
    }
    if (this.openState() || connected.disabled()) {
      return;
    }
    const min = connected.getMinTime();
    const max = connected.getMaxTime();
    const now = new Date();
    const start = connected.getTime() ?? { hours: now.getHours(), minutes: now.getMinutes() };
    this.initialTime.set(clampTime(start, min, max, this.minuteStep()));
    this.openMin.set(min);
    this.openMax.set(max);
    this.resolvedOrientation.set(this.computeOrientation());
    this.activeView.set(null);
    const focused = _getFocusedElementPierceShadowDom();
    this.focusedBeforeOpen = focused instanceof HTMLElement && focused !== document.body ? focused : null;

    const overlayRef = this.createOverlay(connected);
    // Opened from the input (a click, Alt+Down), the popup leaves the focus there: what is typed moves the dial.
    this.autoFocus.set(this.openedAsDialog || !connected.hasFocus());
    this.portal ??= new TemplatePortal(this.panelTemplate(), this.viewContainerRef);
    overlayRef.attach(this.portal);
    this.openState.set(true);
    this.opened.emit();
  }

  /** Closes the picker without changing the value. */
  close(): void {
    if (!this.openState()) {
      return;
    }
    const overlayHost = this.overlayRef?.overlayElement;
    const focused = _getFocusedElementPierceShadowDom();
    // Focus in the popup, or lost by a click on the scrim or the page: back where it was before opening.
    const restore = !focused || focused === document.body || !!(overlayHost && overlayHost.contains(focused));
    const before = this.focusedBeforeOpen;
    this.focusedBeforeOpen = null;
    this.disposeOverlay();
    this.openState.set(false);
    if (restore) {
      if (before?.isConnected) {
        before.focus();
      } else {
        this.connectedInput()?.focus();
      }
    }
    this.closed.emit();
  }

  /** Connects an input to the picker. Called by `input[timePicker]`. */
  registerInput(connected: TimePickerConnectedInput<D>): void {
    const current = this.connectedInput();
    if (current && current !== connected && (typeof ngDevMode === 'undefined' || ngDevMode)) {
      console.warn('time-picker: the picker is already connected to another input.');
    }
    this.connectedInput.set(connected);
  }

  /** Whether the open picker leaves the focus in the input: a popup opened from it, not a dialog. */
  followsInput(): boolean {
    return this.openState() && !this.openedAsDialog;
  }

  /** The input changed while the popup is open: the panel shows its time. Called by `input[timePicker]`. */
  syncFromInput(time: TimeValue | null, view: TimePickerView | null): void {
    if (!this.followsInput()) {
      return;
    }
    if (time) {
      this.initialTime.set(clampTime(time, this.openMin(), this.openMax(), this.minuteStep()));
    }
    if (view) {
      this.activeView.set(view);
    }
  }

  /** Moves the focus into the open panel (Tab from the input). */
  focusPanel(): void {
    this.panel()?.focusInitial();
  }

  /** Element hosting the opened panel, if any. */
  getOverlayHost(): HTMLElement | null {
    return this.overlayRef?.hostElement ?? null;
  }

  protected updatePosition(): void {
    this.overlayRef?.updatePosition();
  }

  protected confirm(time: TimeValue): void {
    const connected = this.connectedInput();
    if (connected) {
      const value = connected.timePickerValueAssigned(time);
      this.selected.emit({ value, source: this });
    }
    this.close();
  }

  ngOnDestroy(): void {
    this.disposeOverlay();
    this.portal = null;
  }

  private localeString(): string | undefined {
    return localeString(this.locale);
  }

  private computeOrientation(): TimePickerOrientation {
    const orientation = this.orientation();
    if (orientation !== 'auto') {
      return orientation;
    }
    if (typeof window === 'undefined') {
      return 'vertical';
    }
    // The vertical dial needs about 560px of height; a landscape phone has less.
    return window.innerHeight < 600 && window.innerWidth > window.innerHeight ? 'horizontal' : 'vertical';
  }

  /** Size of the panel about to open, from the M3 measures, to place it before it renders. */
  private panelSize(): { width: number; height: number } {
    const mode = this.mode();
    const horizontal = this.resolvedOrientation() === 'horizontal';
    if (this.variant() === 'expressive') {
      if (mode !== 'dial') {
        return { width: 304, height: 200 };
      }
      return horizontal ? { width: 572, height: 376 } : { width: 304, height: 472 };
    }
    if (mode === 'input') {
      return { width: 328, height: 250 };
    }
    if (mode === 'scroll') {
      return { width: 328, height: 260 };
    }
    return horizontal ? { width: 572, height: 404 } : { width: 328, height: 524 };
  }

  private createOverlay(connected: TimePickerConnectedInput<D>): OverlayRef {
    this.disposeOverlay();
    const margin = 8;
    const origin = connected.getOverlayOrigin().nativeElement.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
    const size = this.panelSize();
    // A popup that fits neither below nor above the field (or not across the screen) opens as a dialog.
    const fitsVertically = Math.max(viewportHeight - origin.bottom, origin.top) - margin >= size.height;
    const fitsHorizontally = viewportWidth - 2 * margin >= size.width;
    const modal = this.modal() || !fitsVertically || !fitsHorizontally;
    this.openedAsDialog = modal;
    this.placement.set(modal ? 'dialog' : 'below');
    // Aligned on the start of the field, shifted left just enough to stay on screen.
    const offsetX = Math.min(0, viewportWidth - margin - (origin.left + size.width));
    const positionStrategy = modal
      ? createGlobalPositionStrategy(this.injector).centerHorizontally().centerVertically()
      : createFlexibleConnectedPositionStrategy(this.injector, connected.getOverlayOrigin())
          .withFlexibleDimensions(false)
          .withPush(false)
          .withViewportMargin(margin)
          .withTransformOriginOn('.time-picker-panel')
          // Right below the field; above it when there is no room below.
          .withPositions([
            { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetX },
            { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetX, panelClass: 'time-picker-above' },
          ]);

    const overlayRef = createOverlayRef(this.injector, {
      positionStrategy,
      scrollStrategy: modal ? createBlockScrollStrategy(this.injector) : createRepositionScrollStrategy(this.injector),
      direction: this.dir?.value ?? 'ltr',
      hasBackdrop: modal,
      backdropClass: modal ? ['cdk-overlay-dark-backdrop', 'time-picker-backdrop'] : undefined,
      panelClass: 'time-picker-overlay-pane',
    });

    this.overlaySubscriptions = new Subscription();
    if (!modal) {
      this.overlaySubscriptions.add((positionStrategy as FlexibleConnectedPositionStrategy).positionChanges.subscribe(change =>
        this.placement.set(change.connectionPair.originY === 'top' ? 'above' : 'below')));
    }
    this.overlaySubscriptions.add(overlayRef.detachments().subscribe(() => this.close()));
    this.overlaySubscriptions.add(overlayRef.backdropClick().subscribe(() => this.close()));
    this.overlaySubscriptions.add(overlayRef.keydownEvents().subscribe(event => {
      if (event.key === 'Escape' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        event.preventDefault();
        this.close();
      }
    }));
    if (!modal) {
      this.overlaySubscriptions.add(overlayRef.outsidePointerEvents().subscribe(event => {
        const target = _getEventTarget(event) as Node | null;
        const origin = connected.getOverlayOrigin().nativeElement;
        if (target && target !== origin && !origin.contains(target)) {
          this.close();
        }
      }));
    }
    this.overlayRef = overlayRef;
    return overlayRef;
  }

  private disposeOverlay(): void {
    this.overlaySubscriptions.unsubscribe();
    if (this.overlayRef) {
      const ref = this.overlayRef;
      this.overlayRef = null;
      ref.dispose();
    }
  }
}
