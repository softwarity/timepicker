# Release Notes

## NEXT RELEASE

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
