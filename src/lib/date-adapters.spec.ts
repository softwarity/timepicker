import { Component, Provider, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { provideLuxonDateAdapter } from '@angular/material-luxon-adapter';
import { provideMomentDateAdapter } from '@angular/material-moment-adapter';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { enUS, fr } from 'date-fns/locale';
import { DateTime } from 'luxon';
import moment, { Moment } from 'moment';
import { TimePicker } from './time-picker';
import { TimePickerInput } from './time-picker-input';

/** Year, month (0-based), day, hours, minutes. */
type Parts = [number, number, number, number, number];

interface AdapterCase {
  name: string;
  providers: (locale: 'en-US' | 'fr-FR') => Provider[];
  make: (...parts: Parts) => unknown;
  read: (value: unknown) => Parts;
  isNative: (value: unknown) => boolean;
}

const cases: AdapterCase[] = [
  {
    name: 'Luxon',
    providers: locale => [provideLuxonDateAdapter(), { provide: MAT_DATE_LOCALE, useValue: locale }],
    make: (y, m, d, h, min) => DateTime.local(y, m + 1, d, h, min),
    read: v => {
      const dt = v as DateTime;
      return [dt.year, dt.month - 1, dt.day, dt.hour, dt.minute];
    },
    isNative: v => DateTime.isDateTime(v),
  },
  {
    name: 'Moment.js',
    providers: locale => [provideMomentDateAdapter(), { provide: MAT_DATE_LOCALE, useValue: locale }],
    make: (y, m, d, h, min) => moment([y, m, d, h, min]),
    read: v => {
      const mo = v as Moment;
      return [mo.year(), mo.month(), mo.date(), mo.hours(), mo.minutes()];
    },
    isNative: v => moment.isMoment(v),
  },
  {
    name: 'date-fns',
    // The date-fns adapter needs a date-fns locale object, not a string.
    providers: locale => [provideDateFnsAdapter(), { provide: MAT_DATE_LOCALE, useValue: locale === 'fr-FR' ? fr : enUS }],
    make: (y, m, d, h, min) => new Date(y, m, d, h, min),
    read: v => {
      const date = v as Date;
      return [date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()];
    },
    isNative: v => v instanceof Date,
  },
];

@Component({
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, TimePicker, TimePickerInput],
  template: `
    <mat-form-field>
      <input matInput [timePicker]="picker" [formControl]="control" [timePickerMin]="min()" [timePickerMax]="max()">
      <time-picker #picker [format]="format()" (selected)="selected = $event.value" />
    </mat-form-field>
  `,
})
class Host {
  readonly control = new FormControl<unknown>(null);
  readonly format = signal<'12h' | '24h' | 'auto'>('24h');
  readonly min = signal<unknown>(null);
  readonly max = signal<unknown>(null);
  readonly picker = viewChild.required(TimePicker);
  selected: unknown = null;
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

describe.each(cases)('TimePicker with the $name adapter', adapter => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach(e => e.remove()));

  function setup(locale: 'en-US' | 'fr-FR' = 'en-US') {
    TestBed.configureTestingModule({ providers: adapter.providers(locale) });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    return { fixture, host: fixture.componentInstance, input };
  }

  it('shows the value and writes back the same kind of date, keeping the day', async () => {
    const { fixture, host, input } = setup();
    host.control.setValue(adapter.make(2026, 4, 10, 9, 15));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(input.value).toBe('09:15');

    host.picker().open();
    await fixture.whenStable();
    const dial = panel()!.querySelector('[role=slider]')!;
    expect(dial.getAttribute('aria-valuenow')).toBe('9');
    key(dial, 'ArrowRight');
    (panel()!.querySelector('.time-picker-ok') as HTMLButtonElement).click();
    await fixture.whenStable();

    const value = host.control.value;
    expect(adapter.isNative(value)).toBe(true);
    expect(adapter.read(value)).toEqual([2026, 4, 10, 10, 15]);
    expect(adapter.read(host.selected)).toEqual([2026, 4, 10, 10, 15]);
    expect(input.value).toBe('10:15');
  });

  it('turns typed text into a date of the adapter', async () => {
    const { fixture, host, input } = setup();
    host.control.setValue(adapter.make(2026, 4, 10, 9, 15));
    fixture.detectChanges();
    typeInto(input, '14h30');
    await fixture.whenStable();
    expect(adapter.isNative(host.control.value)).toBe(true);
    expect(adapter.read(host.control.value)).toEqual([2026, 4, 10, 14, 30]);
  });

  it('reads an ISO string given to the form control', async () => {
    const { fixture, host, input } = setup();
    host.control.setValue('2026-05-10T18:40:00');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(input.value).toBe('18:40');
  });

  it('validates bounds given as dates of the adapter', async () => {
    const { fixture, host, input } = setup();
    host.min.set(adapter.make(2026, 0, 1, 8, 0));
    host.max.set(adapter.make(2026, 0, 1, 18, 0));
    fixture.detectChanges();

    typeInto(input, '12:00');
    await fixture.whenStable();
    expect(host.control.errors).toBeNull();

    typeInto(input, '07:30');
    await fixture.whenStable();
    expect(host.control.hasError('timePickerMin')).toBe(true);

    typeInto(input, '18:30');
    await fixture.whenStable();
    expect(host.control.hasError('timePickerMax')).toBe(true);
  });

  it('follows the locale of the adapter when the format is auto', async () => {
    const en = setup('en-US');
    en.host.format.set('auto');
    en.host.control.setValue(adapter.make(2026, 4, 10, 14, 5));
    en.fixture.detectChanges();
    await en.fixture.whenStable();
    expect(en.input.value).toBe('2:05 PM');

    TestBed.resetTestingModule();
    const french = setup('fr-FR');
    french.host.format.set('auto');
    french.host.control.setValue(adapter.make(2026, 4, 10, 14, 5));
    french.fixture.detectChanges();
    await french.fixture.whenStable();
    expect(french.input.value).toBe('14:05');
  });
});
