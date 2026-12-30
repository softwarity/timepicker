# Release Notes

## NEXT RELEASE

---

## 1.5.1

### Security
- **Published without a stored token** - the package now reaches npm through trusted publishing: npm accepts it only from this repository's release job, once approved, with its provenance. Nothing changes in how it is used.

---

## 1.5.0

### Features

- **`actionsPosition`**: the keyboard button, Cancel and OK at the `bottom` (default), at the `top`, or `near` the field: on top when the popup opens below it, at the bottom when above. Also in `provideTimePickerOptions`.

---

## 1.4.0

### Features

- **Wheels typed in the page**: in `time-picker-inline`, Enter, Space or a digit on a wheel swaps it to a text field; Enter keeps the value, Esc cancels. In the popup, Enter on a wheel still confirms (OK).

---

## 1.3.0

### Changes

- **Scroll wheels from [@softwarity/scroll-fields](https://github.com/softwarity/scroll-fields)**, closer to the M3 spec: the selected value grows (display large, emphasized) over the others (display medium), the wheel snaps with a spring, hover and focus follow the M3 states. `@softwarity/scroll-fields` is a new peer dependency, installed with the time picker by npm 7 and later.
- **Arrow keys on the wheels as M3 asks**: Down selects the value below (the next one), Up the one above. The wheels are listboxes for screen readers.

---

## 1.2.0

### Features

- **The dial in the page**: `time-picker-inline` takes `mode="dial"`; the value changes at each pick, with no OK button. `orientation` and `autoSwitchToMinutes` apply to it.

---

## 1.1.1

### Changes

- Digits of one width in the field, the selectors, the scroll wheels and the text fields: the time no longer shifts as it is typed.

---

## 1.1.0

### Features

- **Time field without a popup**: `<input matInput timePicker>` with no picker is a time field on its own, edited by segments and with the arrows; `timePickerFormat` and `timePickerInterval` set its format and step.

### Changes

- A second click on the toggle closes the popup.
- On close, the focus goes back where it was when the popup opened (the toggle or the field), also after a click on the scrim or the page.

---

## 1.0.1

### Features

- **Field edited by segments**, like `<input type="time">`: the hours, the minutes and AM/PM are reached with Tab or ← →, and changed with ↑ ↓ (by the interval, inside the bounds); the `:` cannot be erased. Free typing stays on touch screens.
- **The popup follows the field**: opened from the field (a click, Alt+↓), it leaves the focus there and its dial follows what is typed; Tab after the last segment enters it, Enter or Esc closes it.

### Changes

- ↑ ↓ in the field change the time instead of opening the picker; Alt+↓ opens it.

---

## 1.0.0

### Features

- **Material Design 3 time picker**, used like `mat-timepicker`: `input[timePicker]`, `time-picker-toggle`, `time-picker`.
  - **Clock dial**: drag or tap the handle, hours then minutes; two rings in 24-hour format; minutes between labels marked on the handle.
  - **Keyboard input** mode, switchable with the dial.
  - **Vertical and horizontal** layouts; popup right below the field (kept on screen, a dialog when it cannot fit), or centered dialog (`modal`).
  - **Forms**: `ControlValueAccessor` and validator (`timePickerParse`, `timePickerMin`, `timePickerMax`), `matInput` support, lenient parsing of typed times.
  - **Bounds and step**: `timePickerMin` / `timePickerMax`, `interval`.
  - **Date adapters**: works with the native, Luxon, Moment.js and date-fns adapters; the value is a date of the adapter in use.
  - **M3 Expressive**: `variant="expressive"` gives the M3 Expressive look (no headline, higher contrast fields, separate AM/PM buttons); `baseline` stays the default.
  - **Scroll mode**: `mode="scroll"`, two wheels for the hours and minutes, which loop round; swipe, scroll, tap or use the keys.
  - **In the page**: `time-picker-inline`, the scroll or input picker right in the page, without popup or OK button.
  - **Localization**: 12 / 24 hours from the locale, texts from `TimePickerIntl`, app-wide defaults with `provideTimePickerOptions()`.
  - **Theme tokens**: every color, font and size, falling back to the Material 3 system tokens; `overrides()` SCSS mixin.
