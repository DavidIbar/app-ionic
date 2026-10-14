import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';
import { Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ApiConfigService } from '../services/api-config.service';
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
  public email = '';
  public password = '';
  public isSubmitting = false;
  public errorMessage = '';

  async ngOnInit(): Promise<void> {
    await this.apiConfig.initialize();
    this.serverIp = this.apiConfig.getHost();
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
      await this.apiConfig.setHost(this.serverIp);
      const user = await this.authService.login(this.email, this.password);
      await this.router.navigateByUrl(user.role === 'ADMIN' ? '/tabs/admin' : '/tabs/tab1', { replaceUrl: true });
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo iniciar sesión.';
    } finally {
      this.isSubmitting = false;
    }
  }
}
