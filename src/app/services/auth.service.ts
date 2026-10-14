import { Injectable, inject, signal } from '@angular/core';
import axios, { AxiosError } from 'axios';
import { Preferences } from '@capacitor/preferences';
import { ApiConfigService } from './api-config.service';
import { ApiStatusService } from './api-status.service';

const USER_STORAGE_KEY = 'auth_user';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: 'ADMIN' | 'USER';
}

interface LoginSuccessResponse {
  ok: true;
  message: string;
  user: AuthUser;
  token: string;
}

interface LoginErrorResponse {
  ok: false;
  message: string;
}

type LoginResponse = LoginSuccessResponse | LoginErrorResponse;

interface RegisterResponse {
  ok: boolean;
  message: string;
  user?: AuthUser;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  // Signal reactivo con el usuario autenticado (null si no hay sesión).
  public currentUser = signal<AuthUser | null>(null);
  private readonly apiConfig = inject(ApiConfigService);
  private readonly apiStatus = inject(ApiStatusService);

  /**
   * Llama a login.php con { email, password } y guarda al usuario si la
   * respuesta viene con ok: true. Lanza un Error con el mensaje del backend
   * (o uno genérico) cuando falla.
   */
  public async login(email: string, password: string): Promise<AuthUser> {
    try {
      await this.apiConfig.initialize();
      const endpoint = this.apiConfig.endpoint('login.php');
      this.apiStatus.start('Inicio de sesión', 'POST', endpoint, { email, password });
      const response = await axios.post<LoginResponse>(
        endpoint,
        { email, password },
        { headers: { 'Content-Type': 'application/json' }, timeout: 10000 },
      );

      if (!response.data.ok) {
        throw new Error(response.data.message || 'No se pudo iniciar sesión.');
      }
      if (!response.data.token) {
        throw new Error('El servidor no devolvió el token de sesión. Actualiza login.php en XAMPP.');
      }

      this.apiStatus.success(response.data);
      const user = response.data.user;
      this.currentUser.set(user);

      await Preferences.set({
        key: USER_STORAGE_KEY,
        value: JSON.stringify(user),
      });
      await Preferences.set({ key: 'auth_token', value: response.data.token });

      return user;
    } catch (error) {
      this.apiStatus.failure(this.extractErrorMessage(error));
      throw new Error(this.extractErrorMessage(error));
    }

  }

  public async register(name: string, email: string, password: string): Promise<void> {
    try {
      await this.apiConfig.initialize();
      const endpoint = this.apiConfig.endpoint('register.php');
      this.apiStatus.start('Crear cuenta', 'POST', endpoint, { name, email });
      const response = await axios.post<RegisterResponse>(
        endpoint,
        { name, email, password },
        { headers: { 'Content-Type': 'application/json' }, timeout: 10000 },
      );
      if (!response.data.ok) throw new Error(response.data.message || 'No se pudo crear la cuenta.');
      this.apiStatus.success(response.data);
    } catch (error) {
      this.apiStatus.failure(this.extractErrorMessage(error));
      throw new Error(this.extractErrorMessage(error));
    }
  }

  /** Restaura la sesión guardada (por ejemplo, al reabrir la app). */
  public async restoreSession(): Promise<AuthUser | null> {
    const [{ value }, { value: token }] = await Promise.all([
      Preferences.get({ key: USER_STORAGE_KEY }),
      Preferences.get({ key: 'auth_token' }),
    ]);
    if (!token || !value) {
      return this.currentUser();
    }

    let storedUser: Partial<AuthUser>;
    try {
      storedUser = JSON.parse(value) as Partial<AuthUser>;
    } catch {
      this.currentUser.set(null);
      return null;
    }

    const user = storedUser.id && storedUser.name && storedUser.email
      ? {
          id: storedUser.id,
          name: storedUser.name,
          email: storedUser.email,
          role: storedUser.role === 'ADMIN' ? 'ADMIN' : 'USER',
        } satisfies AuthUser
      : null;
    this.currentUser.set(user);
    return user;
  }

  public async logout(): Promise<void> {
    this.currentUser.set(null);
    await Preferences.remove({ key: USER_STORAGE_KEY });
    await Preferences.remove({ key: 'auth_token' });
  }

  public async updateProfile(name: string, email: string): Promise<AuthUser> {
    const currentUser = this.currentUser();
    if (!currentUser) throw new Error('No hay una sesión activa.');
    const updatedUser: AuthUser = { ...currentUser, name: name.trim(), email: email.trim().toLowerCase() };
    if (!updatedUser.name || !updatedUser.email) throw new Error('Nombre y correo son obligatorios.');
    this.currentUser.set(updatedUser);
    await Preferences.set({ key: USER_STORAGE_KEY, value: JSON.stringify(updatedUser) });
    return updatedUser;
  }

  private extractErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<LoginErrorResponse>;
      const backendMessage = axiosError.response?.data?.message;

      if (backendMessage) {
        return backendMessage;
      }

      if (axiosError.code === 'ERR_NETWORK') {
        return 'No se pudo conectar con el servidor. Verifica que el API esté corriendo.';
      }
    }

    return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
  }
}
