import { Injectable, signal } from '@angular/core';
import axios, { AxiosError } from 'axios';
import { Preferences } from '@capacitor/preferences';

// Ajusta esta URL si tu API vive en otro host/puerto (por ejemplo, al probar
// en un dispositivo físico donde "localhost" no apunta a tu máquina).
const LOGIN_URL = 'http://localhost/ionic_api/login.php';
const USER_STORAGE_KEY = 'auth_user';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
}

interface LoginSuccessResponse {
  ok: true;
  message: string;
  user: AuthUser;
}

interface LoginErrorResponse {
  ok: false;
  message: string;
}

type LoginResponse = LoginSuccessResponse | LoginErrorResponse;

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  // Signal reactivo con el usuario autenticado (null si no hay sesión).
  public currentUser = signal<AuthUser | null>(null);

  /**
   * Llama a login.php con { email, password } y guarda al usuario si la
   * respuesta viene con ok: true. Lanza un Error con el mensaje del backend
   * (o uno genérico) cuando falla.
   */
  public async login(email: string, password: string): Promise<AuthUser> {
    try {
      const response = await axios.post<LoginResponse>(
        LOGIN_URL,
        { email, password },
        { headers: { 'Content-Type': 'application/json' } },
      );

      if (!response.data.ok) {
        throw new Error(response.data.message || 'No se pudo iniciar sesión.');
      }

      const user = response.data.user;
      this.currentUser.set(user);

      await Preferences.set({
        key: USER_STORAGE_KEY,
        value: JSON.stringify(user),
      });

      return user;
    } catch (error) {
      throw new Error(this.extractErrorMessage(error));
    }
  }

  /** Restaura la sesión guardada (por ejemplo, al reabrir la app). */
  public async restoreSession(): Promise<AuthUser | null> {
    const { value } = await Preferences.get({ key: USER_STORAGE_KEY });
    const user = value ? (JSON.parse(value) as AuthUser) : null;
    this.currentUser.set(user);
    return user;
  }

  public async logout(): Promise<void> {
    this.currentUser.set(null);
    await Preferences.remove({ key: USER_STORAGE_KEY });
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
