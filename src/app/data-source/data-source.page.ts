import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonTitle, IonToolbar } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowBackOutline, saveOutline } from 'ionicons/icons';
import { Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { ApiConfigService } from '../services/api-config.service';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-data-source',
  templateUrl: './data-source.page.html',
  styleUrls: ['./data-source.page.scss'],
  imports: [FormsModule, RouterLink, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonTitle, IonToolbar],
})
export class DataSourcePage implements OnInit {
  private readonly apiConfig = inject(ApiConfigService);
  public readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  public serverIp = '';
  public serverPort = 80;
  public isSaving = false;
  public message = '';
  public errorMessage = '';

  constructor() {
    addIcons({ arrowBackOutline, saveOutline });
  }

  async ngOnInit(): Promise<void> {
    await this.apiConfig.initialize();
    const config = this.apiConfig.getConfig();
    this.serverIp = config.host;
    this.serverPort = config.port;
  }

  async save(): Promise<void> {
    if (this.isSaving) return;

    this.message = '';
    this.errorMessage = '';
    this.isSaving = true;
    try {
      await this.apiConfig.setConfig({ host: this.serverIp, port: Number(this.serverPort) });
      this.message = 'Origen de datos guardado correctamente.';
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo guardar el origen de datos.';
    } finally {
      this.isSaving = false;
    }
  }

  endpointPreview(): string {
    if (!this.serverIp || !this.serverPort) return 'Completa la IP y el puerto para ver la dirección.';
    return `http://${this.serverIp}:${this.serverPort}/ionic_api/`;
  }

  goBack(): void {
    const destination = this.authService.currentUser() ? '/tabs/tab1' : '/login';
    void this.router.navigateByUrl(destination);
  }
}