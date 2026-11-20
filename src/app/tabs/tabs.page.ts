import { Component, inject } from '@angular/core';
import { IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { triangle, schoolOutline, square, settingsOutline, timeOutline, personCircleOutline, leafOutline, layersOutline, pulseOutline } from 'ionicons/icons';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-tabs',
  templateUrl: 'tabs.page.html',
  styleUrls: ['tabs.page.scss'],
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
})
export class TabsPage {
  public readonly authService = inject(AuthService);
  constructor() {
    addIcons({ triangle, schoolOutline, square, settingsOutline, timeOutline, personCircleOutline, leafOutline, layersOutline, pulseOutline });
  }
}
