import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@softwarity/interactive-code';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './documentation.component.html',
  styleUrl: './documentation.component.scss'
})
export class DocumentationComponent {
  /** Tokens of the theme mixin, with the Material 3 system token each falls back to. */
  /** Token, baseline default, M3 Expressive default (empty: the same). */
  protected readonly tokens: ReadonlyArray<[string, string, string]> = [
    ['container-color', 'surface-container-high', 'surface-container'],
    ['container-shape', 'corner-extra-large (28px)', ''],
    ['container-elevation-shadow', 'level3', ''],
    ['headline-color', 'on-surface-variant', 'no headline, unless set'],
    ['headline-font', 'label-medium', ''],
    ['time-selector-label-font', 'display-large', 'display-large, emphasized'],
    ['time-selector-container-shape', 'corner-small (8px)', 'corner-large (16px)'],
    ['time-selector-selected-container-color', 'primary-container', 'surface-container-lowest'],
    ['time-selector-selected-label-color', 'on-primary-container', 'primary'],
    ['time-selector-selected-outline-color', 'none', 'primary'],
    ['time-selector-unselected-container-color', 'surface-container-highest', 'surface-container-lowest'],
    ['time-selector-unselected-label-color', 'on-surface', ''],
    ['separator-color', 'on-surface', ''],
    ['period-selector-outline-color', 'outline', 'no outline'],
    ['period-selector-label-font', 'title-medium', 'title-medium, emphasized when selected'],
    ['period-selector-container-shape', 'corner-small (8px)', 'corner-large (16px), selected button'],
    ['period-selector-selected-container-color', 'tertiary-container', 'primary-container'],
    ['period-selector-selected-label-color', 'on-tertiary-container', 'on-primary-container'],
    ['period-selector-unselected-container-color', 'none', 'surface-container-lowest'],
    ['period-selector-unselected-label-color', 'on-surface-variant', ''],
    ['clock-dial-size', '256px', ''],
    ['clock-dial-color', 'surface-container-highest', 'surface-container-lowest'],
    ['clock-dial-label-font', 'body-large', ''],
    ['clock-dial-inner-label-font', 'body-medium (24h inner ring)', ''],
    ['clock-dial-label-color', 'on-surface', ''],
    ['clock-dial-selected-label-color', 'on-primary', ''],
    ['clock-dial-selector-color', 'primary (handle, track, center)', ''],
    ['clock-dial-selector-track-width', '2px', ''],
    ['time-field-container-color', 'surface-container-highest', 'surface-container-lowest'],
    ['time-field-container-shape', 'corner-small (8px)', 'corner-large (16px)'],
    ['time-field-label-color', 'on-surface', ''],
    ['time-field-label-font', 'display-medium', 'display-large, emphasized'],
    ['time-field-focus-container-color', 'primary-container', 'surface-container-lowest'],
    ['time-field-focus-label-color', 'on-primary-container', 'primary'],
    ['time-field-focus-outline-color', 'primary', ''],
    ['scroll-field-container-color', 'surface-container-lowest', ''],
    ['scroll-field-container-shape', 'corner-large (16px)', ''],
    ['scroll-field-label-font', 'display-large, emphasized (selected value; the others: display-medium)', ''],
    ['scroll-field-selected-label-color', 'on-surface', ''],
    ['scroll-field-unselected-label-color', 'outline', ''],
    ['supporting-text-color', 'on-surface-variant', 'no supporting text'],
    ['supporting-text-font', 'body-small', ''],
    ['focus-indicator-color', 'secondary', ''],
    ['mode-toggle-color', 'on-surface-variant', ''],
    ['error-color', 'error', ''],
  ];
}
