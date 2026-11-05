import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonTitle, IonToolbar } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowBackOutline, saveOutline } from 'ionicons/icons';
import { Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { ApiConfigService, STATIC_GRAPHQL_PORT, STATIC_XAMPP_PORT } from '../services/api-config.service';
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
  public readonly serverPort = STATIC_XAMPP_PORT;
  public readonly graphqlPort = STATIC_GRAPHQL_PORT;
  public isSaving = false;
  public message = '';
  public errorMessage = '';

  constructor() {
    addIcons({ arrowBackOutline, saveOutline });
  }

  async ngOnInit(): Promise<void> {
    await this.apiConfig.initialize();
    const config = this.apiConfig.getConfig();
    this.serverIp = config.host || 'localhost';
  }

  async save(): Promise<void> {
    if (this.isSaving) return;

    this.message = '';
    this.errorMessage = '';
    this.isSaving = true;
    try {
      await this.apiConfig.setConfig({
        host: this.serverIp,
        port: this.serverPort,
        graphqlPort: this.graphqlPort,
      });
      this.message = 'Origen de datos guardado correctamente.';
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo guardar el origen de datos.';
    } finally {
      this.isSaving = false;
    }
  }

  endpointPreview(): string {
    if (!this.serverIp) return 'Completa la IP para ver la dirección.';
    return `http://${this.serverIp}:${this.serverPort}/ionic_api/`;
  }

  graphqlEndpointPreview(): string {
    if (!this.serverIp) return 'Completa la IP para ver la dirección.';
    return `http://${this.serverIp}:${this.graphqlPort}/graphql`;
  }

  goBack(): void {
    const destination = this.authService.currentUser() ? '/tabs/tab1' : '/login';
    void this.router.navigateByUrl(destination);
  }
}
