import { ChangeDetectionStrategy, Component, booleanAttribute, computed, inject, input } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { TimePicker } from './time-picker';
import { TimePickerIntl } from './time-picker-intl';
import { toSignal } from '@angular/core/rxjs-interop';
import { map, startWith } from 'rxjs';

/**
 * Button opening a `time-picker`, and closing it when it is open, usually placed in the suffix of a form field:
 * `<time-picker-toggle matIconSuffix [for]="picker" />`.
 * Project an element with the `timePickerToggleIcon` attribute to replace the clock icon.
 */
@Component({
  selector: 'time-picker-toggle',
  exportAs: 'timePickerToggle',
  imports: [MatIconButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'class': 'time-picker-toggle',
    '[attr.tabindex]': 'null',
    '(click)': 'toggle($event)',
  },
  template: `
    <button matIconButton type="button"
      aria-haspopup="dialog"
      [attr.aria-label]="label()"
      [attr.aria-labelledby]="ariaLabelledby() || null"
      [attr.aria-expanded]="timePicker().isOpen()"
      [attr.tabindex]="isDisabled() ? -1 : tabIndex()"
      [disabled]="isDisabled()"
      [disableRipple]="disableRipple()">
      <ng-content select="[timePickerToggleIcon]">
        <svg class="time-picker-toggle-default-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
          <path fill="currentColor" d="m15.3 16.7 1.4-1.4-3.7-3.7V7h-2v5.4ZM12 22q-2.075 0-3.9-.788-1.825-.787-3.175-2.137-1.35-1.35-2.137-3.175Q2 14.075 2 12t.788-3.9q.787-1.825 2.137-3.175 1.35-1.35 3.175-2.138Q9.925 2 12 2t3.9.787q1.825.788 3.175 2.138 1.35 1.35 2.137 3.175Q22 9.925 22 12t-.788 3.9q-.787 1.825-2.137 3.175-1.35 1.35-3.175 2.137Q14.075 22 12 22Zm0-10Zm0 8q3.325 0 5.663-2.337Q20 15.325 20 12t-2.337-5.663Q15.325 4 12 4T6.338 6.337Q4 8.675 4 12t2.338 5.663Q8.675 20 12 20Z"/>
        </svg>
      </ng-content>
    </button>
  `,
  styles: `
    :host { display: inline-block; }
    .time-picker-toggle-default-icon { display: block; margin: auto; }
  `,
})
export class TimePickerToggle<D> {
  private readonly intl = inject(TimePickerIntl);
  private readonly intlChanges = toSignal(this.intl.changes.pipe(startWith(null), map(() => ({}))), { requireSync: true });

  /** The picker to open. */
  readonly timePicker = input.required<TimePicker<D>>({ alias: 'for' });
  /** Accessible label; defaults to the `openPicker` text of `TimePickerIntl`. */
  readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });
  readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });
  /** Disables the button; it is also disabled while the picker's input is. */
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly tabIndex = input<number | null>(null);
  readonly disableRipple = input(false, { transform: booleanAttribute });

  protected readonly isDisabled = computed(() => this.disabled() || this.timePicker().disabled());

  protected readonly label = computed(() => {
    this.intlChanges();
    return this.ariaLabelledby() ? null : (this.ariaLabel() ?? this.intl.openPicker);
  });

  /** Opens the picker, or closes it when it is open. */
  protected toggle(event: Event): void {
    if (!this.isDisabled()) {
      const picker = this.timePicker();
      if (picker.isOpen()) {
        picker.close();
      } else {
        picker.open();
      }
      event.stopPropagation();
    }
  }
}
