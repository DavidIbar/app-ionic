import { Injectable, inject, signal } from '@angular/core';
import axios, { AxiosError } from 'axios';
import { Preferences } from '@capacitor/preferences';
import { ApiConfigService } from './api-config.service';
import { ApiStatusService } from './api-status.service';
import { NetworkService } from './network.service';

const USER_STORAGE_KEY = 'auth_user';
const CACHED_USER_KEY = 'auth_last_cached_user';
const CACHED_TOKEN_KEY = 'auth_last_cached_token';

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
  public isOfflineSession = signal<boolean>(false);
  private readonly apiConfig = inject(ApiConfigService);
  private readonly apiStatus = inject(ApiStatusService);
  private readonly networkService = inject(NetworkService);

  /**
   * Llama a login.php con { email, password } y guarda al usuario si la
   * respuesta viene con ok: true. Si no hay conexión pero existe una sesión
   * previamente autenticada en caché para ese correo, restaura el acceso local.
   */
  public async login(email: string, password: string): Promise<AuthUser> {
    try {
      await this.apiConfig.initialize();
      const endpoint = this.apiConfig.endpoint('login.php');
      this.apiStatus.start('Inicio de sesión', 'POST', endpoint, { email, password: '[REDACTED]' });

      if (!this.networkService.isOnline()) {
        const offlineUser = await this.tryOfflineLogin(email);
        if (offlineUser) {
          this.apiStatus.failure('Modo sin conexión: sesión restaurada desde caché local.');
          return offlineUser;
        }
        throw new Error(
          'No hay conexión a Internet y no existe una sesión previa en caché para este correo.'
        );
      }

      const response = await axios.post<LoginResponse>(
        endpoint,
        { email, password },
        { headers: { 'Content-Type': 'application/json' }, timeout: 8000 },
      );

      if (!response.data.ok) {
        throw new Error(response.data.message || 'No se pudo iniciar sesión.');
      }
      if (!response.data.token) {
        throw new Error('El servidor no devolvió el token de sesión. Actualiza login.php en XAMPP.');
      }

      this.apiStatus.success(response.data);
      this.networkService.reportNetworkSuccess();
      const user = response.data.user;
      this.currentUser.set(user);
      this.isOfflineSession.set(false);

      await Preferences.set({
        key: USER_STORAGE_KEY,
        value: JSON.stringify(user),
      });
      await Preferences.set({ key: 'auth_token', value: response.data.token });
      await Preferences.set({ key: CACHED_USER_KEY, value: JSON.stringify(user) });
      await Preferences.set({ key: CACHED_TOKEN_KEY, value: response.data.token });

      return user;
    } catch (error) {
      if (axios.isAxiosError(error) && (error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED')) {
        this.networkService.reportNetworkFailure('Servidor de autenticación no disponible.');
        const offlineUser = await this.tryOfflineLogin(email);
        if (offlineUser) {
          this.apiStatus.failure('Servidor no disponible: sesión restaurada desde caché local.');
          return offlineUser;
        }
      }
      const message = this.extractErrorMessage(error);
      this.apiStatus.failure(message);
      throw new Error(message);
    }
  }

  private async tryOfflineLogin(email: string): Promise<AuthUser | null> {
    const [{ value: cachedUserRaw }, { value: cachedToken }] = await Promise.all([
      Preferences.get({ key: CACHED_USER_KEY }),
      Preferences.get({ key: CACHED_TOKEN_KEY }),
    ]);
    if (!cachedUserRaw) return null;
    try {
      const parsed = JSON.parse(cachedUserRaw) as AuthUser;
      if (parsed.email && parsed.email.toLowerCase() === email.trim().toLowerCase()) {
        this.currentUser.set(parsed);
        this.isOfflineSession.set(true);
        await Preferences.set({ key: USER_STORAGE_KEY, value: JSON.stringify(parsed) });
        await Preferences.set({ key: 'auth_token', value: cachedToken || 'offline-cached-token' });
        return parsed;
      }
    } catch {
      return null;
    }
    return null;
  }

  public async register(name: string, email: string, password: string): Promise<void> {
    try {
      await this.apiConfig.initialize();
      const endpoint = this.apiConfig.endpoint('register.php');
      this.apiStatus.start('Crear cuenta', 'POST', endpoint, { name, email });
      if (!this.networkService.isOnline()) {
        throw new Error('Necesitas conexión a Internet para registrar una cuenta nueva.');
      }
      const response = await axios.post<RegisterResponse>(
        endpoint,
        { name, email, password },
        { headers: { 'Content-Type': 'application/json' }, timeout: 8000 },
      );
      if (!response.data.ok) throw new Error(response.data.message || 'No se pudo crear la cuenta.');
      this.apiStatus.success(response.data);
      this.networkService.reportNetworkSuccess();
    } catch (error) {
      const message = this.extractErrorMessage(error);
      this.apiStatus.failure(message);
      throw new Error(message);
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
    this.isOfflineSession.set(false);
    await Preferences.remove({ key: USER_STORAGE_KEY });
    await Preferences.remove({ key: 'auth_token' });
  }

  public async updateProfile(name: string, email: string): Promise<AuthUser> {
    const currentUser = this.currentUser();
    if (!currentUser) throw new Error('No hay una sesión activa.');
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedName || !trimmedEmail) throw new Error('Nombre y correo son obligatorios.');

    let updatedUser: AuthUser = { ...currentUser, name: trimmedName, email: trimmedEmail };

    if (this.networkService.isOnline()) {
      try {
        await this.apiConfig.initialize();
        const endpoint = this.apiConfig.endpoint('update_profile.php');
        const { value: token } = await Preferences.get({ key: 'auth_token' });
        if (token) {
          this.apiStatus.start('Actualizar perfil', 'PUT', endpoint, { name: trimmedName, email: trimmedEmail });
          const response = await axios.put<{ ok: boolean; message?: string; user?: AuthUser }>(
            endpoint,
            { name: trimmedName, email: trimmedEmail },
            {
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                'X-Auth-Token': token,
              },
              timeout: 8000,
            }
          );
          if (response.data.ok && response.data.user) {
            updatedUser = response.data.user;
            this.apiStatus.success(response.data);
            this.networkService.reportNetworkSuccess();
          }
        }
      } catch (error) {
        if (axios.isAxiosError(error) && error.response && error.response.status >= 400 && error.response.status < 500) {
          const message = this.extractErrorMessage(error);
          this.apiStatus.failure(message);
          throw new Error(message);
        }
        console.warn('No se pudo sincronizar el perfil con el servidor, guardando localmente:', error);
      }
    }

    this.currentUser.set(updatedUser);
    await Preferences.set({ key: USER_STORAGE_KEY, value: JSON.stringify(updatedUser) });
    await Preferences.set({ key: CACHED_USER_KEY, value: JSON.stringify(updatedUser) });
    return updatedUser;
  }

  private extractErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<LoginErrorResponse>;
      const backendMessage = axiosError.response?.data?.message;

      if (backendMessage) {
        return backendMessage;
      }

      if (axiosError.code === 'ECONNABORTED') {
        return 'El servidor tardó demasiado en responder. Verifica tu conexión de red.';
      }

      if (axiosError.code === 'ERR_NETWORK') {
        return 'No se pudo conectar con el servidor. Verifica que Apache/XAMPP esté corriendo o usa una cuenta guardada en caché.';
      }
    }

    return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
  }
}
