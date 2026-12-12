import { Component, CUSTOM_ELEMENTS_SCHEMA, OnDestroy, computed, effect, signal } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { TimePicker, TimePickerInput, TimePickerToggle } from '@softwarity/timepicker';
import { LocalizedPickerComponent } from './localized-picker.component';
import '@softwarity/interactive-code';

const PALETTES = [
  'red', 'green', 'blue', 'yellow', 'cyan', 'magenta',
  'orange', 'chartreuse', 'spring-green', 'azure', 'violet', 'rose'
] as const;

/** Theme tokens the playground can override, with a light and a dark sample value. */
interface TokenOverride {
  key: string;
  token: string;
  enabled: ReturnType<typeof signal<boolean>>;
  light: ReturnType<typeof signal<string>>;
  dark: ReturnType<typeof signal<string>>;
}

function token(key: string, light: string, dark: string): TokenOverride {
  return { key, token: `--time-picker-${key}`, enabled: signal(false), light: signal(light), dark: signal(dark) };
}

@Component({
  imports: [
    DatePipe,
    JsonPipe,
    FormsModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    TimePicker,
    TimePickerInput,
    TimePickerToggle,
    LocalizedPickerComponent,
  ],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './playground.component.html',
  styleUrl: './playground.component.scss'
})
export class PlaygroundComponent implements OnDestroy {
  protected readonly palettes = PALETTES;
  protected readonly isDarkMode = signal(document.body.classList.contains('dark-mode'));
  protected readonly darkModeClass = computed(() => (this.isDarkMode() ? 'dark-mode' : ''));
  protected readonly selectedPalette = signal('violet');

  // Picker options
  protected readonly format = signal<'auto' | '12h' | '24h'>('12h');
  protected readonly mode = signal<'dial' | 'input'>('dial');
  protected readonly orientation = signal<'auto' | 'vertical' | 'horizontal'>('vertical');
  protected readonly modal = signal(false);
  protected readonly interval = signal('1m');
  protected readonly autoSwitchToMinutes = signal(true);
  protected readonly hideModeToggle = signal(false);
  protected readonly useMin = signal(false);
  protected readonly useMax = signal(false);
  protected readonly time = signal<Date | null>(new Date(2026, 0, 1, 9, 30));
  protected readonly lastEvent = signal('—');
  protected readonly appearance = signal<'fill' | 'outline'>('outline');
  protected readonly plainTime = signal<Date | null>(null);

  // Reactive forms
  protected readonly control = new FormControl<Date | null>(null, Validators.required);

  // Theme tokens
  protected readonly tokens = {
    containerColor: token('container-color', '#fff8e1', '#1a237e'),
    clockDialColor: token('clock-dial-color', '#ffe082', '#303f9f'),
    selectorColor: token('clock-dial-selector-color', '#d84315', '#ffab40'),
    selectedLabel: token('clock-dial-selected-label-color', '#ffffff', '#3e2723'),
    timeSelectorSelected: token('time-selector-selected-container-color', '#ffccbc', '#5d4037'),
    timeSelectorSelectedLabel: token('time-selector-selected-label-color', '#bf360c', '#ffccbc'),
    periodSelected: token('period-selector-selected-container-color', '#c8e6c9', '#2e7d32'),
    periodSelectedLabel: token('period-selector-selected-label-color', '#1b5e20', '#c8e6c9'),
  };
  protected readonly containerShapeEnabled = signal(false);
  protected readonly containerShape = signal(12);
  protected readonly dialSizeEnabled = signal(false);
  protected readonly dialSize = signal(224);

  constructor() {
    effect(() => {
      const palette = this.selectedPalette();
      const html = document.documentElement;
      PALETTES.forEach(p => html.classList.remove(p));
      html.classList.add(palette);
    });

    // The picker opens in an overlay at the end of <body>: tokens go on the root element.
    effect(() => {
      const style = document.documentElement.style;
      for (const t of Object.values(this.tokens)) {
        if (t.enabled()) {
          style.setProperty(t.token, `light-dark(${t.light()}, ${t.dark()})`);
        } else {
          style.removeProperty(t.token);
        }
      }
      if (this.containerShapeEnabled()) {
        style.setProperty('--time-picker-container-shape', `${this.containerShape()}px`);
      } else {
        style.removeProperty('--time-picker-container-shape');
      }
      if (this.dialSizeEnabled()) {
        style.setProperty('--time-picker-clock-dial-size', `${this.dialSize()}px`);
      } else {
        style.removeProperty('--time-picker-clock-dial-size');
      }
    });
  }

  ngOnDestroy(): void {
    const style = document.documentElement.style;
    for (const t of Object.values(this.tokens)) {
      style.removeProperty(t.token);
    }
    style.removeProperty('--time-picker-container-shape');
    style.removeProperty('--time-picker-clock-dial-size');
  }

  protected toggleColorScheme(): void {
    this.isDarkMode.update(dark => !dark);
    document.body.classList.toggle('dark-mode', this.isDarkMode());
  }

  protected onSelected(value: Date): void {
    this.lastEvent.set(`selected ${value.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
  }
}
