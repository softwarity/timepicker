import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@softwarity/interactive-code';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './documentation.component.html',
  styleUrl: './documentation.component.scss'
})
export class DocumentationComponent {
  /** Tokens of the theme mixin, with the Material 3 system token each falls back to. */
  protected readonly tokens: ReadonlyArray<[string, string]> = [
    ['container-color', 'surface-container-high'],
    ['container-shape', 'corner-extra-large (28px)'],
    ['container-elevation-shadow', 'level3'],
    ['headline-color', 'on-surface-variant'],
    ['headline-font', 'label-medium'],
    ['time-selector-label-font', 'display-large'],
    ['time-selector-container-shape', 'corner-small (8px)'],
    ['time-selector-selected-container-color', 'primary-container'],
    ['time-selector-selected-label-color', 'on-primary-container'],
    ['time-selector-unselected-container-color', 'surface-container-highest'],
    ['time-selector-unselected-label-color', 'on-surface'],
    ['separator-color', 'on-surface'],
    ['period-selector-outline-color', 'outline'],
    ['period-selector-label-font', 'title-medium'],
    ['period-selector-container-shape', 'corner-small (8px)'],
    ['period-selector-selected-container-color', 'tertiary-container'],
    ['period-selector-selected-label-color', 'on-tertiary-container'],
    ['period-selector-unselected-label-color', 'on-surface-variant'],
    ['clock-dial-size', '256px'],
    ['clock-dial-color', 'surface-container-highest'],
    ['clock-dial-label-font', 'body-large'],
    ['clock-dial-inner-label-font', 'body-medium (24h inner ring)'],
    ['clock-dial-label-color', 'on-surface'],
    ['clock-dial-selected-label-color', 'on-primary'],
    ['clock-dial-selector-color', 'primary (handle, track, center)'],
    ['clock-dial-selector-track-width', '2px'],
    ['time-field-container-color', 'surface-container-highest'],
    ['time-field-container-shape', 'corner-small (8px)'],
    ['time-field-label-color', 'on-surface'],
    ['time-field-label-font', 'display-medium'],
    ['time-field-focus-container-color', 'primary-container'],
    ['time-field-focus-label-color', 'on-primary-container'],
    ['time-field-focus-outline-color', 'primary'],
    ['supporting-text-color', 'on-surface-variant'],
    ['supporting-text-font', 'body-small'],
    ['focus-indicator-color', 'secondary'],
    ['mode-toggle-color', 'on-surface-variant'],
    ['error-color', 'error'],
  ];
}
