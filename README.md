<p align="center">
  <a href="https://www.softwarity.io/">
    <img src="https://www.softwarity.io/img/softwarity.svg" alt="Softwarity" height="60">
  </a>
</p>

# @softwarity/timepicker

<p align="center">
  <a href="https://www.npmjs.com/package/@softwarity/timepicker">
    <img src="https://img.shields.io/npm/v/@softwarity/timepicker?color=blue&label=npm" alt="npm version">
  </a>
  <a href="https://github.com/softwarity/timepicker/blob/main/LICENSE">
    <img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="license">
  </a>
</p>

Material Design 3 time picker for Angular: a clock dial, scroll wheels and a keyboard input, baseline or M3 Expressive, in a popup below the field, in a dialog or in the page. Used like Angular Material's `mat-timepicker`: an input, a toggle, a picker.

**[Live Demo](https://softwarity.github.io/timepicker/)**

<p align="center">
  <a href="https://softwarity.github.io/timepicker/">
    <img src="assets/dial.png" alt="Clock dial" height="300">
  </a>
  <a href="https://softwarity.github.io/timepicker/">
    <img src="assets/dial-24h.png" alt="24-hour dial" height="300">
  </a>
  <a href="https://softwarity.github.io/timepicker/">
    <img src="assets/input.png" alt="Keyboard input" height="300">
  </a>
</p>

## Features

- **Material Design 3** — dial, input and scroll modes, vertical and horizontal layouts, as the M3 time picker spec draws them
- **Baseline or Expressive** — the original M3 look, or M3 Expressive (`variant="expressive"`)
- **Clock dial** — drag or tap the handle; hours then minutes; a two-ring dial in 24-hour format
- **Scroll wheels** — swipe, scroll or tap the hours and minutes, which loop round; the M3 Expressive scroll fields of [@softwarity/scroll-fields](https://github.com/softwarity/scroll-fields)
- **Keyboard input** — two text fields, switchable with the dial or the wheels at any time
- **In the page** — `time-picker-inline` shows the wheels, the dial or the fields right in the page, no popup
- **Field edited by segments** — like `<input type="time">`: hours, minutes and AM/PM reached with Tab, changed with the arrows; the open popup follows what is typed
- **Field without a popup** — `<input matInput timePicker>` alone: a time field typed and changed with the arrows
- **Like `mat-timepicker`** — `input[timePicker]`, `time-picker-toggle`, `time-picker`; forms, validation and `matInput` included
- **Bounds and step** — `timePickerMin` / `timePickerMax` disable what is out of range; `interval` sets the minute step
- **Localized** — 12 or 24 hours from the locale, texts from `TimePickerIntl`
- **Themeable** — follows `mat.theme()`; every color, font and size is a token you can override
- **Accessible** — slider semantics on the dial, full keyboard support

## Installation

```bash
npm install @softwarity/timepicker
```

Requires Angular and Angular Material 22+, and a `DateAdapter` (the native one is used when none is provided). The value is a date of that adapter: `Date`, Luxon `DateTime`, `Moment` or date-fns `Date`, as with `mat-timepicker`.

## Usage

```typescript
import { provideNativeDateAdapter } from '@angular/material/core';
import { TimePicker, TimePickerInput, TimePickerToggle } from '@softwarity/timepicker';

@Component({
  imports: [MatFormFieldModule, MatInputModule, FormsModule, TimePicker, TimePickerInput, TimePickerToggle],
  providers: [provideNativeDateAdapter()],
  templateUrl: './app.component.html'
})
export class AppComponent {
  time = signal<Date | null>(null);
}
```

```html
<mat-form-field>
  <mat-label>Meeting time</mat-label>
  <input matInput [timePicker]="picker" [(ngModel)]="time">
  <time-picker-toggle matIconSuffix [for]="picker" />
  <time-picker #picker />
</mat-form-field>
```

Values are dates: only their time of day changes. With `matInput`, bind with `ngModel`, a form control, or `[value]` + `(valueChange)`.

## API

### `time-picker`

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `format` | `'12h' \| '24h' \| 'auto'` | `'auto'` | Hour cycle; `auto` follows the locale |
| `mode` | `'dial' \| 'input' \| 'scroll'` | `'dial'` | Mode the picker opens in |
| `variant` | `'baseline' \| 'expressive'` | `'baseline'` | Material Design 3, or M3 Expressive |
| `orientation` | `'vertical' \| 'horizontal' \| 'auto'` | `'auto'` | `auto`: horizontal on a short landscape screen |
| `modal` | `boolean` | `false` | Centered dialog over a scrim instead of a popup. A popup that fits neither below nor above the field opens as a dialog anyway |
| `interval` | `number \| string` | 1 minute | Minute step: `15m`, `1h`, `30 min` or seconds |
| `autoSwitchToMinutes` | `boolean` | `true` | Go to the minutes once an hour is picked |
| `hideModeToggle` | `boolean` | `false` | Hide the switch to the keyboard input |
| `actionsPosition` | `'bottom' \| 'top' \| 'near'` | `'bottom'` | Where the keyboard switch, Cancel and OK go; `near`: on the side of the field (top below it, bottom above it). A dialog keeps them at the bottom |
| `headline` | `string` | — | Replaces *Select time* / *Enter time* |
| `aria-label`, `aria-labelledby`, `panelClass` | | | As on `mat-timepicker` |

Outputs: `selected`, `opened`, `closed`. Methods: `open()`, `close()`. Signal: `isOpen`.

### `input[timePicker]`

| Input | Type | Description |
|-------|------|-------------|
| `timePicker` | `TimePicker` | The picker to open; omitted (`timePicker` alone), the field has no popup |
| `value` | `D \| null` | The selected time, as a date (model) |
| `timePickerMin`, `timePickerMax` | `D \| string` | Bounds, as dates or `'08:30'` |
| `timePickerOpenOnClick` | `boolean` | Open on click (default `true`) |
| `disabled` | `boolean` | Disables the input and the picker |
| `timePickerFormat`, `timePickerInterval` | | Without a picker: `12h`/`24h`/`auto` and the minute step of the arrows |

The field is edited segment by segment, like `<input type="time">`: the `:` cannot be erased, typing `2119` gives `21:19`. On touch screens the text is typed freely; pasted text is read leniently (`14:30`, `14h30`, `1430`, `2:30 pm`…). The popup opened from the field (a click, Alt+↓) leaves the focus there and follows what is typed.

Without a picker the field is a time field on its own, like `<input type="time">` but in the Material style:

```html
<input matInput timePicker [(ngModel)]="time" timePickerFormat="12h" timePickerInterval="5m">
```

Validation errors: `timePickerParse`, `timePickerMin`, `timePickerMax`.

### `time-picker-inline`

A picker in the page: no popup, no OK button, the value changes as the user scrolls, picks on the dial or types.

```html
<time-picker-inline [(value)]="alarm" />
<time-picker-inline formControlName="start" mode="dial" format="24h" />
```

Inputs: `value` (model), `mode` (`'scroll'`, `'dial'` or `'input'`), `variant` (default `'expressive'`), `format`, `interval`, `min`, `max`, `hideModeToggle`, `disabled`; with the dial, `orientation` and `autoSwitchToMinutes`. A `ControlValueAccessor`.

### `time-picker-toggle`

Opens the picker; clicked again, closes it. Inputs: `for` (the picker), `aria-label`, `disabled`, `tabIndex`, `disableRipple`. Project `[timePickerToggleIcon]` to change the icon.

### Defaults and texts

```typescript
providers: [
  provideTimePickerOptions({ format: '24h', interval: '5m', variant: 'expressive' }),
  { provide: TimePickerIntl, useClass: MyTimePickerIntl }, // selectTime, cancel, ok, hour, am, pm…
]
```

## Theming

The picker follows your Material 3 theme. To change some tokens:

```scss
@use '@softwarity/timepicker/time-picker-theme' as time-picker;

:root {
  @include time-picker.overrides((
    clock-dial-selector-color: #006a6a,
    container-shape: 16px,
  ));
}
```

Each token is also a CSS variable, `--time-picker-<token>`. The full list is in the [demo](https://softwarity.github.io/timepicker/) and in [`_time-picker-theme.scss`](src/lib/_time-picker-theme.scss).

## Keyboard

| Key | Action |
|-----|--------|
| Tab / Shift+Tab, ← → | In the field: next / previous segment (hours, minutes, AM/PM); Tab after the last one enters the open popup |
| ↑ ↓ | In the field: changes the segment, by the interval, skipping times out of bounds |
| Alt+↓ / Alt+↑ | In the field: opens / closes the picker |
| Arrows | On the dial: previous / next hour or minute. In a text field: next / previous value |
| ↓ ↑ | On a wheel: the value below (next) / above (previous), as M3 asks |
| Enter, Space, a digit | On a wheel in the page (`time-picker-inline`): types the value; Enter keeps it, Esc cancels |
| Page Up / Page Down | On the dial: 3 hours or 5 minutes. On a wheel: 3 hours or 5 steps |
| Home / End | On the dial or a wheel: first / last value |
| Enter | OK (popup) |
| Esc | Cancel |

## License

Apache-2.0
