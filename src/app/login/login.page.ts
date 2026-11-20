import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';
import { Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ApiConfigService, STATIC_GRAPHQL_PORT, STATIC_XAMPP_PORT } from '../services/api-config.service';
import { ApiStatusComponent } from '../components/api-status/api-status.component';

@Component({
  selector: 'app-login',
  templateUrl: 'login.page.html',
  styleUrls: ['login.page.scss'],
  imports: [IonContent, FormsModule, ApiStatusComponent, RouterLink],
})
export class LoginPage implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly apiConfig = inject(ApiConfigService);

  public serverIp = '';
  public readonly xamppPort = STATIC_XAMPP_PORT;
  public readonly graphqlPort = STATIC_GRAPHQL_PORT;
  public email = '';
  public password = '';
  public isSubmitting = false;
  public errorMessage = '';

  async ngOnInit(): Promise<void> {
    await this.apiConfig.initialize();
    this.serverIp = this.apiConfig.getHost() || 'localhost';
    await this.redirectIfAuthenticated();
  }

  async ionViewWillEnter(): Promise<void> {
    await this.redirectIfAuthenticated();
  }

  private async redirectIfAuthenticated(): Promise<void> {
    const user = this.authService.currentUser() ?? (await this.authService.restoreSession());
    if (user) {
      await this.router.navigateByUrl(user.role === 'ADMIN' ? '/tabs/admin' : '/tabs/tab1', {
        replaceUrl: true,
      });
    }
  }

  get xamppEndpointPreview(): string {
    const host = (this.serverIp || 'localhost').trim();
    return `http://${host}:${this.xamppPort}/ionic_api/`;
  }

  get graphqlEndpointPreview(): string {
    const host = (this.serverIp || 'localhost').trim();
    return `http://${host}:${this.graphqlPort}/graphql`;
  }

  focusField(field: 'email' | 'password' | 'submit' | 'ip'): void {
    void field;
  }

  async onSubmit(): Promise<void> {
    if (this.isSubmitting) {
      return;
    }

    this.errorMessage = '';

    if (!this.serverIp || !this.email || !this.password) {
      this.errorMessage = 'Ingresa la IP del servidor, tu correo y contraseña.';
      return;
    }

    this.isSubmitting = true;

    try {
      await this.apiConfig.setConfig({
        host: this.serverIp,
        port: this.xamppPort,
        graphqlPort: this.graphqlPort,
      });
      const user = await this.authService.login(this.email, this.password);
      await this.router.navigateByUrl(user.role === 'ADMIN' ? '/tabs/admin' : '/tabs/tab1', { replaceUrl: true });
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo iniciar sesión.';
    } finally {
      this.isSubmitting = false;
    }
  }
}
