import { Component, getDebugNode, signal, viewChild } from '@angular/core';
import { ScrollField } from '@softwarity/scroll-fields';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TimePicker } from './time-picker';
import { TimePickerInline } from './time-picker-inline';
import { TimePickerInput } from './time-picker-input';
import { TimePickerMode, TimePickerVariant } from './time-utils';

@Component({
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, TimePicker, TimePickerInput],
  template: `
    <mat-form-field>
      <input matInput [timePicker]="picker" [formControl]="control" [timePickerMin]="min()">
      <time-picker #picker [variant]="variant()" [mode]="mode()" [format]="format()" [interval]="interval()" />
    </mat-form-field>
  `,
})
class PopupHost {
  readonly control = new FormControl<Date | null>(new Date(2026, 4, 10, 9, 15));
  readonly variant = signal<TimePickerVariant>('baseline');
  readonly mode = signal<TimePickerMode>('dial');
  readonly format = signal<'12h' | '24h'>('24h');
  readonly interval = signal<string | null>(null);
  readonly min = signal<string | null>(null);
  readonly picker = viewChild.required(TimePicker);
}

@Component({
  imports: [ReactiveFormsModule, TimePickerInline],
  template: `<time-picker-inline [formControl]="control" [mode]="mode()" format="24h" interval="5m" />`,
})
class InlineHost {
  readonly control = new FormControl<Date | null>(new Date(2026, 4, 10, 9, 15));
  readonly mode = signal<'scroll' | 'dial' | 'input'>('scroll');
}

function panel(): HTMLElement | null {
  return document.querySelector('time-picker-panel');
}

function key(target: Element, key: string) {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

function wheels(root: ParentNode = document): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('scroll-field [role=listbox]'));
}

/** Value of the scroll field a wheel belongs to. */
function wheelValue(wheel: HTMLElement): unknown {
  return (getDebugNode(wheel.closest('scroll-field'))!.componentInstance as ScrollField).value();
}

async function openPopup(setup?: (host: PopupHost) => void) {
  TestBed.configureTestingModule({ providers: [provideNativeDateAdapter()] });
  const fixture = TestBed.createComponent(PopupHost);
  setup?.(fixture.componentInstance);
  fixture.detectChanges();
  fixture.componentInstance.picker().open();
  await fixture.whenStable();
  return { fixture, host: fixture.componentInstance };
}

describe('TimePicker variants', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach(e => e.remove()));

  it('shows the headline in the baseline variant only', async () => {
    const { fixture, host } = await openPopup();
    expect(panel()!.classList).not.toContain('time-picker-panel-expressive');
    expect(panel()!.querySelector('.time-picker-headline')?.textContent).toContain('Select time');

    host.picker().close();
    host.variant.set('expressive');
    fixture.detectChanges();
    host.picker().open();
    await fixture.whenStable();
    expect(panel()!.classList).toContain('time-picker-panel-expressive');
    expect(panel()!.querySelector('.time-picker-headline')).toBeNull();
    expect(panel()!.querySelector('[role=slider]')).not.toBeNull();
  });

  it('picks a time on the expressive dial as on the baseline one', async () => {
    const { fixture, host } = await openPopup(h => h.variant.set('expressive'));
    key(panel()!.querySelector('[role=slider]')!, 'ArrowRight');
    (panel()!.querySelector('.time-picker-ok') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(host.control.value!.getHours()).toBe(10);
  });
});

describe('TimePicker scroll mode', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach(e => e.remove()));

  it('shows an hour wheel and a minute wheel on the current time', async () => {
    await openPopup(h => h.mode.set('scroll'));
    const [hour, minute] = wheels(panel()!);
    expect(hour.getAttribute('aria-label')).toBe('Hour');
    expect(wheelValue(hour)).toBe(9);
    expect(wheelValue(minute)).toBe(15);
    expect(panel()!.querySelector('[role=slider]')).toBeNull();
  });

  it('turns the wheels with the arrow keys and writes the time on OK', async () => {
    const { fixture, host } = await openPopup(h => h.mode.set('scroll'));
    const [hour, minute] = wheels(panel()!);
    // Down: the value below, the next one; up: the one above (M3).
    key(hour, 'ArrowDown');
    key(minute, 'ArrowUp');
    await fixture.whenStable();
    expect(wheelValue(hour)).toBe(10);
    expect(wheelValue(minute)).toBe(14);
    (panel()!.querySelector('.time-picker-ok') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect([host.control.value!.getHours(), host.control.value!.getMinutes()]).toEqual([10, 14]);
  });

  it('confirms with Enter on a wheel, which stays a wheel in the popup', async () => {
    const { fixture, host } = await openPopup(h => h.mode.set('scroll'));
    const [hour] = wheels(panel()!);
    key(hour, 'ArrowDown');
    key(hour, 'Enter');
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(host.control.value!.getHours()).toBe(10);
  });

  it('loops round and offers the minutes of the interval only', async () => {
    const { fixture } = await openPopup(h => {
      h.mode.set('scroll');
      h.interval.set('5m');
      h.control.setValue(new Date(2026, 0, 1, 23, 55));
    });
    const [hour, minute] = wheels(panel()!);
    expect(minute.querySelectorAll('.scroll-field-item').length).toBeGreaterThan(0);
    key(minute, 'ArrowDown');
    key(hour, 'ArrowDown');
    await fixture.whenStable();
    expect(wheelValue(minute)).toBe(0);
    expect(wheelValue(hour)).toBe(0);
  });

  it('uses 12-hour wheels with AM/PM in 12-hour format', async () => {
    const { fixture } = await openPopup(h => {
      h.mode.set('scroll');
      h.format.set('12h');
      h.control.setValue(new Date(2026, 0, 1, 14, 0));
    });
    const [hour] = wheels(panel()!);
    expect(wheelValue(hour)).toBe(2);
    (panel()!.querySelectorAll('.time-picker-period-button')[0] as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(wheelValue(hour)).toBe(2);
    expect(panel()!.querySelector('.time-picker-period-button.selected')!.textContent!.trim()).toBe('AM');
  });

  it('keeps the wheels within the bounds', async () => {
    const { fixture } = await openPopup(h => {
      h.mode.set('scroll');
      h.min.set('08:00');
      h.control.setValue(new Date(2026, 0, 1, 8, 30));
    });
    const [hour] = wheels(panel()!);
    expect(Array.from(hour.querySelectorAll('.scroll-field-item-disabled')).map(e => e.textContent)).toContain('07');
    // Up skips the hours before 08:00 and loops round to the last one.
    key(hour, 'ArrowUp');
    await fixture.whenStable();
    expect(wheelValue(hour)).toBe(23);
  });

  it('switches to the keyboard input and back to the wheels', async () => {
    const { fixture } = await openPopup(h => h.mode.set('scroll'));
    const toggle = () => panel()!.querySelector('.time-picker-mode-toggle') as HTMLButtonElement;
    expect(toggle().getAttribute('aria-label')).toBe('Switch to text input mode');
    toggle().click();
    await fixture.whenStable();
    expect(panel()!.querySelectorAll('.time-picker-field-input').length).toBe(2);
    expect(toggle().getAttribute('aria-label')).toBe('Switch to scroll mode');
    toggle().click();
    await fixture.whenStable();
    expect(wheels(panel()!).length).toBe(2);
  });
});

describe('TimePickerInline', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideNativeDateAdapter()] });
    const fixture = TestBed.createComponent(InlineHost);
    fixture.detectChanges();
    return { fixture, host: fixture.componentInstance, element: fixture.nativeElement as HTMLElement };
  }

  it('sits in the page with no OK button and shows the value', async () => {
    const { fixture, element } = setup();
    await fixture.whenStable();
    expect(document.querySelector('.cdk-overlay-pane')).toBeNull();
    expect(element.querySelector('.time-picker-ok')).toBeNull();
    const [hour, minute] = wheels(element);
    expect(wheelValue(hour)).toBe(9);
    expect(wheelValue(minute)).toBe(15);
    expect(document.activeElement).not.toBe(hour);
  });

  it('writes every change to the form at once, keeping the day', async () => {
    const { fixture, host, element } = setup();
    await fixture.whenStable();
    const [hour, minute] = wheels(element);
    key(hour, 'ArrowDown');
    key(minute, 'ArrowDown');
    await fixture.whenStable();
    const value = host.control.value!;
    expect([value.getDate(), value.getHours(), value.getMinutes()]).toEqual([10, 10, 20]);
  });

  it('swaps a wheel to a text field with Enter or typing, no OK to confirm in the page', async () => {
    const { fixture, host, element } = setup();
    await fixture.whenStable();
    const [hour] = wheels(element);
    hour.focus();
    key(hour, 'Enter');
    await fixture.whenStable();
    const input = hour.closest('scroll-field')!.querySelector<HTMLInputElement>('.scroll-field-input')!;
    expect(document.activeElement).toBe(input);
    input.value = '11';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: '11' }));
    key(input, 'Enter');
    await fixture.whenStable();
    expect(host.control.value!.getHours()).toBe(11);
  });

  it('follows the form and its disabled state', async () => {
    const { fixture, host, element } = setup();
    host.control.setValue(new Date(2026, 4, 10, 18, 40));
    await fixture.whenStable();
    expect(wheelValue(wheels(element)[0])).toBe(18);
    host.control.disable();
    await fixture.whenStable();
    expect(element.querySelector('time-picker-inline')!.hasAttribute('inert')).toBe(true);
  });

  it('can be typed in', async () => {
    const { fixture, host, element } = setup();
    host.mode.set('input');
    await fixture.whenStable();
    const [hour] = Array.from(element.querySelectorAll<HTMLInputElement>('.time-picker-field-input'));
    hour.value = '16';
    hour.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(host.control.value!.getHours()).toBe(16);
  });

  it('offers the dial, changing the value at each pick, with the mode toggle below it', async () => {
    const { fixture, host, element } = setup();
    host.mode.set('dial');
    await fixture.whenStable();
    const dial = element.querySelector('[role=slider]')!;
    expect(dial.getAttribute('aria-valuenow')).toBe('9');
    expect(element.querySelector('.time-picker-ok')).toBeNull();
    expect(element.querySelector('.time-picker-actions .time-picker-mode-toggle')).not.toBeNull();
    expect(element.querySelector('.time-picker-side .time-picker-mode-toggle')).toBeNull();
    key(dial, 'ArrowRight');
    await fixture.whenStable();
    expect(host.control.value!.getHours()).toBe(10);
    (element.querySelector('.time-picker-mode-toggle') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(element.querySelector('.time-picker-field-input')).not.toBeNull();
    (element.querySelector('.time-picker-mode-toggle') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(element.querySelector('[role=slider]')).not.toBeNull();
  });
});
