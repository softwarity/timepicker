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
      <input matInput [timePicker]="picker" [formControl]="control" [timePickerMin]="min()">
      <time-picker-toggle matIconSuffix [for]="picker" />
      <time-picker #picker [format]="format()" [interval]="interval()" />
    </mat-form-field>
    <button class="after">after</button>
  `,
})
class Host {
  readonly control = new FormControl<Date | null>(null);
  readonly format = signal<'12h' | '24h'>('24h');
  readonly interval = signal<string | null>(null);
  readonly min = signal<string | null>(null);
  readonly picker = viewChild.required(TimePicker);
}

function setup(format: '12h' | '24h' = '24h') {
  TestBed.configureTestingModule({ providers: [provideNativeDateAdapter()] });
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.format.set(format);
  fixture.detectChanges();
  const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
  return { fixture, host: fixture.componentInstance, input };
}

function press(target: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

function type(input: HTMLInputElement, keys: string) {
  for (const key of keys) {
    press(input, key);
  }
}

function selected(input: HTMLInputElement): string {
  return input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0);
}

function hm(value: Date | null): [number, number] | null {
  return value ? [value.getHours(), value.getMinutes()] : null;
}

function panel(): HTMLElement | null {
  return document.querySelector('time-picker-panel');
}

describe('input[timePicker] segments', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach(e => e.remove()));

  it('types 21:19 segment by segment, the separator written for the user', async () => {
    const { fixture, host, input } = setup();
    input.focus();
    type(input, '21');
    expect(input.value).toBe('21:--');
    expect(selected(input)).toBe('--');
    type(input, '19');
    await fixture.whenStable();
    expect(input.value).toBe('21:19');
    expect(hm(host.control.value)).toEqual([21, 19]);
    expect(host.control.errors).toBeNull();
  });

  it('keeps the separator: Backspace empties a segment, then goes back', async () => {
    const { fixture, host, input } = setup();
    host.control.setValue(new Date(2026, 0, 1, 21, 19));
    fixture.detectChanges();
    input.focus();
    press(input, 'Tab');
    expect(selected(input)).toBe('19');
    press(input, 'Backspace');
    await fixture.whenStable();
    expect(input.value).toBe('21:--');
    expect(host.control.value).toBeNull();
    expect(host.control.hasError('timePickerParse')).toBe(true);
    press(input, 'Backspace');
    expect(selected(input)).toBe('21');
    type(input, ':');
    expect(input.value).toBe('21:--');
    expect(selected(input)).toBe('--');
    type(input, '5');
    await fixture.whenStable();
    expect(input.value).toBe('21:05');
    expect(hm(host.control.value)).toEqual([21, 5]);
  });

  it('moves between the segments with Tab, then leaves the field', () => {
    const { fixture, host, input } = setup('12h');
    host.control.setValue(new Date(2026, 0, 1, 21, 19));
    fixture.detectChanges();
    input.focus();
    expect(input.value).toBe('9:19 PM');
    expect(selected(input)).toBe('9');
    expect(press(input, 'Tab').defaultPrevented).toBe(true);
    expect(selected(input)).toBe('19');
    press(input, 'Tab');
    expect(selected(input)).toBe('PM');
    expect(press(input, 'Tab').defaultPrevented).toBe(false);
    press(input, 'Tab', { shiftKey: true });
    expect(selected(input)).toBe('19');
    press(input, 'ArrowLeft');
    expect(selected(input)).toBe('9');
  });

  it('changes the segment with the arrows, by the interval and inside the bounds', async () => {
    const { fixture, host, input } = setup('12h');
    host.interval.set('15m');
    host.min.set('08:00');
    host.control.setValue(new Date(2026, 0, 1, 8, 10));
    fixture.detectChanges();
    input.focus();
    press(input, 'ArrowDown');
    await fixture.whenStable();
    // 7 AM down to 12 AM are before 08:00: the hour goes round, within AM, to 11.
    expect(input.value).toBe('11:10 AM');
    expect(selected(input)).toBe('11');
    press(input, 'Tab');
    press(input, 'ArrowUp');
    await fixture.whenStable();
    expect(input.value).toBe('11:15 AM');
    press(input, 'Tab');
    press(input, 'p');
    await fixture.whenStable();
    expect(input.value).toBe('11:15 PM');
    expect(selected(input)).toBe('PM');
    expect(hm(host.control.value)).toEqual([23, 15]);
  });

  it('fills an empty field with the arrows', async () => {
    const { fixture, host, input } = setup();
    input.focus();
    press(input, 'ArrowUp');
    await fixture.whenStable();
    expect(input.value).toMatch(/^\d\d:\d\d$/);
    expect(host.control.value).not.toBeNull();
  });

  it('opens with Alt+Down, keeps the focus in the input and moves the dial with what is typed', async () => {
    const { fixture, host, input } = setup();
    host.control.setValue(new Date(2026, 0, 1, 9, 15));
    fixture.detectChanges();
    input.focus();
    press(input, 'ArrowDown', { altKey: true });
    await fixture.whenStable();
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(input);
    const dial = () => panel()!.querySelector('[role=slider]')!;
    expect(dial().getAttribute('aria-valuenow')).toBe('9');

    type(input, '14');
    await fixture.whenStable();
    expect(dial().getAttribute('aria-valuenow')).toBe('15');
    expect(panel()!.querySelectorAll('.time-picker-selector')[1].classList).toContain('selected');
    press(input, 'ArrowDown');
    await fixture.whenStable();
    expect(dial().getAttribute('aria-valuenow')).toBe('14');
    expect(panel()!.querySelectorAll('.time-picker-selector')[0].textContent).toBe('14');

    // Tab after the last segment: into the popup.
    press(input, 'Tab');
    press(input, 'Tab');
    await fixture.whenStable();
    expect(panel()!.contains(document.activeElement)).toBe(true);
  });

  it('closes with Enter and Escape, keeping what was typed', async () => {
    const { fixture, host, input } = setup();
    input.focus();
    input.click();
    await fixture.whenStable();
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(input);
    type(input, '0730');
    press(input, 'Enter');
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(hm(host.control.value)).toEqual([7, 30]);
    press(input, 'ArrowDown', { altKey: true });
    await fixture.whenStable();
    press(input, 'Escape');
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(hm(host.control.value)).toEqual([7, 30]);
  });

  it('gives the focus to the popup opened from the toggle', async () => {
    const { fixture } = setup();
    (fixture.nativeElement.querySelector('time-picker-toggle button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(panel()!.contains(document.activeElement)).toBe(true);
  });

  it('closes the popup with a second click on the toggle', async () => {
    const { fixture, host } = setup();
    const button = fixture.nativeElement.querySelector('time-picker-toggle button') as HTMLButtonElement;
    // A press focuses the button, then takes the focus out of the popup, before the click.
    button.focus();
    button.click();
    await fixture.whenStable();
    expect(host.picker().isOpen()).toBe(true);
    (document.activeElement as HTMLElement).blur();
    button.click();
    await fixture.whenStable();
    expect(host.picker().isOpen()).toBe(false);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('closes the popup when the focus moves on to another field', async () => {
    const { fixture, input } = setup();
    input.focus();
    press(input, 'ArrowDown', { altKey: true });
    await fixture.whenStable();
    (fixture.nativeElement.querySelector('.after') as HTMLButtonElement).focus();
    await fixture.whenStable();
    expect(panel()).toBeNull();
  });
});

@Component({
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, TimePickerInput],
  template: `
    <mat-form-field>
      <input matInput timePicker [formControl]="control" [timePickerFormat]="format()" timePickerInterval="15m">
    </mat-form-field>
  `,
})
class AloneHost {
  readonly control = new FormControl<Date | null>(null);
  readonly format = signal<'12h' | '24h'>('24h');
}

describe('input[timePicker] without a picker', () => {
  function setupAlone(format: '12h' | '24h') {
    TestBed.configureTestingModule({ providers: [provideNativeDateAdapter()] });
    const fixture = TestBed.createComponent(AloneHost);
    fixture.componentInstance.format.set(format);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    return { fixture, host: fixture.componentInstance, input };
  }

  it('edits the time by segments in 24h, with no popup', async () => {
    const { fixture, host, input } = setupAlone('24h');
    expect(input.getAttribute('aria-haspopup')).toBeNull();
    input.click();
    input.focus();
    press(input, 'ArrowDown', { altKey: true });
    await fixture.whenStable();
    expect(panel()).toBeNull();
    type(input, '2119');
    await fixture.whenStable();
    expect(input.value).toBe('21:19');
    expect(hm(host.control.value)).toEqual([21, 19]);
  });

  it('follows its own format and interval in 12h', async () => {
    const { fixture, host, input } = setupAlone('12h');
    input.focus();
    type(input, '0730p');
    await fixture.whenStable();
    expect(input.value).toBe('7:30 PM');
    press(input, 'Tab', { shiftKey: true });
    press(input, 'ArrowUp');
    await fixture.whenStable();
    expect(input.value).toBe('7:45 PM');
    expect(hm(host.control.value)).toEqual([19, 45]);
  });
});
