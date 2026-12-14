import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TimePicker } from './time-picker';
import { TimePickerInput } from './time-picker-input';
import { TimePickerToggle } from './time-picker-toggle';

@Component({
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, TimePicker, TimePickerInput, TimePickerToggle],
  template: `
    <mat-form-field>
      <input matInput [timePicker]="picker" [formControl]="control" [timePickerMin]="min()" [timePickerMax]="max()">
      <time-picker-toggle matIconSuffix [for]="picker" />
      <time-picker #picker [format]="format()" [mode]="mode()" [actionsPosition]="actions()" [modal]="modal()" interval="5m" (selected)="selected = $event.value" />
    </mat-form-field>
  `,
})
class Host {
  readonly control = new FormControl<Date | null>(null);
  readonly format = signal<'12h' | '24h'>('24h');
  readonly mode = signal<'dial' | 'input'>('dial');
  readonly min = signal<string | null>(null);
  readonly max = signal<string | null>(null);
  readonly actions = signal<'bottom' | 'top' | 'near'>('bottom');
  readonly modal = signal(false);
  readonly picker = viewChild.required(TimePicker);
  selected: Date | null = null;
}

function setup() {
  TestBed.configureTestingModule({ providers: [provideNativeDateAdapter()] });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
  return { fixture, host: fixture.componentInstance, input };
}

function panel(): HTMLElement | null {
  return document.querySelector('time-picker-panel');
}

function key(target: Element, key: string) {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

function typeInto(input: HTMLInputElement, text: string) {
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('TimePicker', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach(e => e.remove()));

  it('opens from the toggle, below the field', async () => {
    const { fixture } = setup();
    (fixture.nativeElement.querySelector('time-picker-toggle button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(panel()).not.toBeNull();
    expect(panel()!.textContent).toContain('Select time');
    expect(fixture.componentInstance.picker().isOpen()).toBe(true);
  });

  it('puts the actions on top, or near the field, on demand', async () => {
    const { fixture, host } = setup();
    const onTop = async () => {
      fixture.detectChanges();
      host.picker().open();
      await fixture.whenStable();
      const top = panel()!.classList.contains('time-picker-panel-actions-top');
      host.picker().close();
      await fixture.whenStable();
      return top;
    };
    expect(await onTop()).toBe(false);
    host.actions.set('top');
    expect(await onTop()).toBe(true);
    // Below the field, near is on top.
    host.actions.set('near');
    expect(await onTop()).toBe(true);
    // A dialog is not by the field: the actions stay at the bottom.
    host.modal.set(true);
    expect(await onTop()).toBe(false);
  });

  it('starts from the value of the input and writes the confirmed time back', async () => {
    const { fixture, host, input } = setup();
    host.control.setValue(new Date(2026, 4, 10, 9, 15));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(input.value).toBe('09:15');

    host.picker().open();
    await fixture.whenStable();
    const dial = panel()!.querySelector('[role=slider]')!;
    expect(dial.getAttribute('aria-valuenow')).toBe('9');
    key(dial, 'ArrowRight');
    await fixture.whenStable();
    expect(dial.getAttribute('aria-valuenow')).toBe('10');

    (panel()!.querySelector('.time-picker-ok') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(panel()).toBeNull();
    const value = host.control.value!;
    expect([value.getFullYear(), value.getMonth(), value.getDate(), value.getHours(), value.getMinutes()]).toEqual([2026, 4, 10, 10, 15]);
    expect(host.selected).toEqual(value);
    expect(input.value).toBe('10:15');
  });

  it('keeps the value on cancel and on Escape', async () => {
    const { fixture, host } = setup();
    host.control.setValue(new Date(2026, 0, 1, 9, 15));
    host.picker().open();
    await fixture.whenStable();
    key(panel()!.querySelector('[role=slider]')!, 'ArrowRight');
    key(panel()!, 'Escape');
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(host.control.value!.getHours()).toBe(9);
  });

  it('moves minutes by the interval', async () => {
    const { fixture, host } = setup();
    host.control.setValue(new Date(2026, 0, 1, 9, 15));
    host.picker().open();
    await fixture.whenStable();
    (panel()!.querySelectorAll('.time-picker-selector')[1] as HTMLButtonElement).click();
    await fixture.whenStable();
    const dial = panel()!.querySelector('[role=slider]')!;
    key(dial, 'ArrowRight');
    await fixture.whenStable();
    expect(dial.getAttribute('aria-valuenow')).toBe('20');
  });

  it('shows AM/PM in 12-hour format only', async () => {
    const { fixture, host } = setup();
    host.picker().open();
    await fixture.whenStable();
    expect(panel()!.querySelector('.time-picker-period')).toBeNull();
    host.picker().close();
    host.format.set('12h');
    fixture.detectChanges();
    host.picker().open();
    await fixture.whenStable();
    expect(panel()!.querySelector('.time-picker-period')).not.toBeNull();
  });

  it('accepts typed times in the input mode', async () => {
    const { fixture, host } = setup();
    host.mode.set('input');
    fixture.detectChanges();
    host.picker().open();
    await fixture.whenStable();
    const [hour, minute] = Array.from(panel()!.querySelectorAll<HTMLInputElement>('.time-picker-field-input'));
    typeInto(hour, '17');
    typeInto(minute, '45');
    key(minute, 'Enter');
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect([host.control.value!.getHours(), host.control.value!.getMinutes()]).toEqual([17, 45]);
  });

  it('parses typed text and validates the bounds', async () => {
    const { fixture, host, input } = setup();
    host.min.set('08:00');
    host.max.set('18:00');
    fixture.detectChanges();

    typeInto(input, '14h30');
    await fixture.whenStable();
    expect(host.control.value!.getHours()).toBe(14);
    expect(host.control.errors).toBeNull();

    typeInto(input, 'not a time');
    await fixture.whenStable();
    expect(host.control.hasError('timePickerParse')).toBe(true);

    typeInto(input, '07:00');
    await fixture.whenStable();
    expect(host.control.hasError('timePickerMin')).toBe(true);

    typeInto(input, '19:00');
    await fixture.whenStable();
    expect(host.control.hasError('timePickerMax')).toBe(true);
  });

  it('disables the hours outside the bounds on the dial', async () => {
    const { fixture, host } = setup();
    host.min.set('08:00');
    host.max.set('18:00');
    fixture.detectChanges();
    host.picker().open();
    await fixture.whenStable();
    const disabled = Array.from(panel()!.querySelectorAll('.dial-labels:not(.on-handle) .dial-label-set.active text.disabled'))
      .map(t => t.textContent);
    expect(disabled).toContain('7');
    expect(disabled).toContain('19');
    expect(disabled).not.toContain('8');
    expect(disabled).not.toContain('18');
  });

  it('does not open while the input is disabled', async () => {
    const { fixture, host } = setup();
    host.control.disable();
    fixture.detectChanges();
    host.picker().open();
    await fixture.whenStable();
    expect(panel()).toBeNull();
  });
});
