import { Component, inject } from '@angular/core';
import { IonButton, IonIcon, IonModal } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { closeOutline, informationCircleOutline } from 'ionicons/icons';
import { ApiStatusService } from '../../services/api-status.service';

@Component({
  selector: 'app-api-status',
  templateUrl: './api-status.component.html',
  styleUrls: ['./api-status.component.scss'],
  imports: [IonButton, IonIcon, IonModal],
})
export class ApiStatusComponent {
  readonly apiStatus = inject(ApiStatusService);
  public isOpen = false;

  constructor() {
    addIcons({ closeOutline, informationCircleOutline });
  }

  open(): void {
    if (this.apiStatus.lastRequest()) this.isOpen = true;
  }

  close(): void {
    this.isOpen = false;
  }

  statusLabel(): string {
    const state = this.apiStatus.lastRequest()?.state;
    return state === 'loading' ? 'Conectando...' : state === 'success' ? 'Conexión correcta' : 'Error de conexión';
  }
}