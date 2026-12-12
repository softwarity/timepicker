import { Component, Injectable, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TimePicker, TimePickerInput, TimePickerIntl, TimePickerToggle } from '@softwarity/timepicker';

@Injectable()
export class FrTimePickerIntl extends TimePickerIntl {
  override selectTime = 'Choisir l’heure';
  override enterTime = 'Saisir l’heure';
  override cancel = 'Annuler';
  override ok = 'OK';
  override hour = 'Heure';
  override minute = 'Minute';
  override period = 'Période';
  override switchToInput = 'Passer à la saisie au clavier';
  override switchToDial = 'Passer au cadran';
  override openPicker = 'Ouvrir le sélecteur d’heure';
  override invalidTime = 'Heure invalide';
}

/** A picker in French: the locale gives the 24-hour clock, the intl the texts. */
@Component({
  selector: 'app-localized-picker',
  imports: [DatePipe, FormsModule, MatFormFieldModule, MatInputModule, TimePicker, TimePickerInput, TimePickerToggle],
  providers: [
    { provide: MAT_DATE_LOCALE, useValue: 'fr-FR' },
    { provide: TimePickerIntl, useClass: FrTimePickerIntl },
  ],
  template: `
    <mat-form-field appearance="outline">
      <mat-label>Heure du rendez-vous</mat-label>
      <input matInput [timePicker]="picker" [(ngModel)]="time">
      <time-picker-toggle matIconSuffix [for]="picker" />
      <time-picker #picker />
    </mat-form-field>
    <div class="result-display"><span class="label">value:</span> <code>{{ time() | date: 'HH:mm' }}</code></div>
  `,
})
export class LocalizedPickerComponent {
  protected readonly time = signal<Date | null>(new Date(2026, 0, 1, 14, 30));
}
