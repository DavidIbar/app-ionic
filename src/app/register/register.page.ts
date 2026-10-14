import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ApiConfigService } from '../services/api-config.service';
import { ApiStatusComponent } from '../components/api-status/api-status.component';

@Component({
  selector: 'app-register',
  templateUrl: 'register.page.html',
  styleUrls: ['../login/login.page.scss'],
  imports: [IonContent, FormsModule, ApiStatusComponent, RouterLink],
})
export class RegisterPage implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly apiConfig = inject(ApiConfigService);

  public serverIp = '';
  public name = '';
  public email = '';
  public password = '';
  public passwordConfirmation = '';
  public isSubmitting = false;
  public errorMessage = '';
  public successMessage = '';

  async ngOnInit(): Promise<void> {
    await this.apiConfig.initialize();
    this.serverIp = this.apiConfig.getHost();
  }

  async onSubmit(): Promise<void> {
    if (this.isSubmitting) return;
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.serverIp || !this.name.trim() || !this.email || !this.password) {
      this.errorMessage = 'Completa el servidor, nombre, correo y contraseña.';
      return;
    }
    if (this.password.length < 8) {
      this.errorMessage = 'La contraseña debe tener al menos 8 caracteres.';
      return;
    }
    if (this.password !== this.passwordConfirmation) {
      this.errorMessage = 'Las contraseñas no coinciden.';
      return;
    }

    this.isSubmitting = true;
    try {
      await this.apiConfig.setHost(this.serverIp);
      await this.authService.register(this.name.trim(), this.email.trim(), this.password);
      this.successMessage = 'Cuenta creada correctamente. Ya puedes iniciar sesión.';
      setTimeout(() => void this.router.navigateByUrl('/login'), 900);
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo crear la cuenta.';
    } finally {
      this.isSubmitting = false;
    }
  }
}
