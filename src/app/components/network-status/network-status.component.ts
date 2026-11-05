import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonSpinner } from '@ionic/angular';
import { NetworkService } from '../../services/network.service';

@Component({
  selector: 'app-network-status',
  templateUrl: './network-status.component.html',
  styleUrls: ['./network-status.component.scss'],
  standalone: true,
  imports: [CommonModule, IonSpinner],
})
export class NetworkStatusComponent {
  readonly networkService = inject(NetworkService);

  toggleOfflineTest(): void {
    this.networkService.toggleSimulatedOffline();
  }

  async syncNow(): Promise<void> {
    await this.networkService.forceSync();
  }
}
