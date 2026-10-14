import { Injectable, inject, signal } from '@angular/core';
import { Storage } from '@ionic/storage-angular';
import { Preferences } from '@capacitor/preferences';
import { ApiConfigService } from './api-config.service';
import { RestApiService } from './rest-api.service';

const CACHE_PREFIX = 'wellness_history_';

export type Energy = 'high' | 'medium' | 'low';

export interface Checkin {
  id?: number;
  user_id: number;
  name: string;
  email: string;
  age: number | null;
  role: string;
  energy: Energy;
  slept_well: boolean;
  mood: number;
  stress_level: number;
  movement_minutes: number;
  focus_level: number;
  note: string;
  study_performance: number | null;
  created_at?: string;
}

interface ApiResponse {
  ok: boolean;
  message?: string;
  id?: number;
  history?: Checkin[];
  checkin?: Checkin;
}

@Injectable({ providedIn: 'root' })
export class WellnessService {
  private readonly storage = inject(Storage);
  private readonly apiConfig = inject(ApiConfigService);
  private readonly restApi = inject(RestApiService);
  private readonly storageReady: Promise<Storage>;
  readonly isOnline = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly isUsingCachedHistory = signal(false);


  constructor() {
    this.storageReady = this.storage.create();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
    }
  }

  async createCheckin(checkin: Checkin): Promise<number> {
    let savedCheckin: Checkin = { ...checkin, id: Date.now(), created_at: new Date().toISOString() };
    try {
      await this.apiConfig.initialize();
      const { value: token } = await Preferences.get({ key: 'auth_token' });
      const response = await this.restApi.post<ApiResponse>('save_checkin.php', checkin, {
        headers: this.authHeaders(token),
      });
      if (!response.ok || !response.id) {
        throw new Error(response.message || 'No se pudo guardar el check-in.');
      }
      savedCheckin = { ...savedCheckin, id: response.id };
    } catch (error) {
      if (this.isOnline()) throw error;
    }

    const storage = await this.storageReady;
    await storage.set(String(savedCheckin.id), savedCheckin);
    return savedCheckin.id ?? 0;
  }

  async getAllCheckins(): Promise<Checkin[]> {
    const storage = await this.storageReady;
    const keys = await storage.keys();
    const checkinKeys = keys.filter((key) => /^\d+$/.test(key));
    const checkins = await Promise.all(
      checkinKeys.map((key) => storage.get(key) as Promise<Checkin | null>),
    );

    return checkins.filter((checkin): checkin is Checkin => checkin !== null);
  }

  async getCheckinById(id: number): Promise<Checkin | null> {
    const storage = await this.storageReady;
    return storage.get(String(id)) as Promise<Checkin | null>;
  }

  async updateCheckin(checkin: Checkin): Promise<Checkin> {
    if (checkin.id === undefined) throw new Error('El check-in necesita un id para actualizarse.');

    const existingCheckin = await this.getCheckinById(checkin.id);
    if (!existingCheckin) throw new Error('No se encontró el check-in que se quiere actualizar.');
    this.validateCheckin(checkin);
    await this.apiConfig.initialize();
    const { value: token } = await Preferences.get({ key: 'auth_token' });
    const response = await this.restApi.put<ApiResponse>('update_checkin.php', checkin, {
      headers: this.authHeaders(token),
    });
    if (!response.ok || !response.checkin) {
      throw new Error(response.message || 'No se pudo actualizar el check-in.');
    }
    const updatedCheckin = response.checkin;
    const storage = await this.storageReady;
    await storage.set(String(checkin.id), updatedCheckin);
    return updatedCheckin;
  }

  async patchCheckin(id: number, changes: Partial<Checkin>): Promise<Checkin> {
    if (!Number.isInteger(id) || id < 1 || Object.keys(changes).length === 0) {
      throw new Error('Indica un check-in y al menos un campo para actualizar.');
    }
    await this.apiConfig.initialize();
    const { value: token } = await Preferences.get({ key: 'auth_token' });
    const response = await this.restApi.patch<ApiResponse, Partial<Checkin>>('update_checkin.php', {
      id,
      ...changes,
    }, { headers: this.authHeaders(token) });
    if (!response.ok || !response.checkin) {
      throw new Error(response.message || 'No se pudo actualizar parcialmente el check-in.');
    }
    const storage = await this.storageReady;
    await storage.set(String(id), response.checkin);
    return response.checkin;
  }

  async deleteCheckin(id: number): Promise<void> {
    if (!Number.isInteger(id) || id < 1) throw new Error('El check-in necesita un id válido para eliminarse.');
    await this.apiConfig.initialize();
    const { value: token } = await Preferences.get({ key: 'auth_token' });
    const response = await this.restApi.delete<ApiResponse>('delete_checkin.php', {
      params: { id },
      headers: this.authHeaders(token),
    });
    if (!response.ok) throw new Error(response.message || 'No se pudo eliminar el check-in.');
    const storage = await this.storageReady;
    await storage.remove(String(id));
  }

  async getHistory(userId: number, from?: string, to?: string): Promise<Checkin[]> {
    if (!this.isOnline()) {
      const cachedHistory = await this.readCachedHistory(userId);
      if (cachedHistory !== null) {
        this.isUsingCachedHistory.set(true);
        return cachedHistory;
      }
      throw new Error('No hay conexión a Internet y no existe historial local.');
    }

    try {
      await this.apiConfig.initialize();
      const { value: token } = await Preferences.get({ key: 'auth_token' });
      const response = await this.restApi.get<ApiResponse>('checkin_history.php', { user_id: userId, from, to }, {
        headers: this.authHeaders(token),
      });
      if (!response.ok) throw new Error(response.message || 'No se pudo cargar el historial.');
      const history = Array.isArray(response.history) ? response.history : [];
      this.isUsingCachedHistory.set(false);
      void this.saveCachedHistory(userId, history).catch((cacheError: unknown) => {
        console.warn('No se pudo actualizar la caché del historial.', cacheError);
      });
      return history;
    } catch (error) {
      const cachedHistory = await this.readCachedHistory(userId);
      if (cachedHistory !== null) {
        this.isUsingCachedHistory.set(true);
        return cachedHistory;
      }
      throw error instanceof Error ? error : new Error('No se pudo cargar el historial.');
    }
  }

  async getCachedHistory(userId: number): Promise<Checkin[]> {
    return (await this.readCachedHistory(userId)) ?? [];
  }

  private async saveCachedHistory(userId: number, history: Checkin[]): Promise<void> {
    await Preferences.set({ key: `${CACHE_PREFIX}${userId}`, value: JSON.stringify(history.slice(-30)) });
  }

  private async readCachedHistory(userId: number): Promise<Checkin[] | null> {
    const result = await Preferences.get({ key: `${CACHE_PREFIX}${userId}` });
    if (result.value === null) return null;
    try {
      return JSON.parse(result.value) as Checkin[];
    } catch {
      return null;
    }
  }

  private readonly handleOnline = (): void => this.isOnline.set(true);
  private readonly handleOffline = (): void => this.isOnline.set(false);

  private authHeaders(token: string | null): Record<string, string> {
    return token ? { Authorization: `Bearer ${token}`, 'X-Auth-Token': token } : {};
  }

  private validateCheckin(checkin: Checkin): void {
    if (!['high', 'medium', 'low'].includes(checkin.energy)
      || !Number.isInteger(checkin.mood) || checkin.mood < 1 || checkin.mood > 5
      || !Number.isInteger(checkin.stress_level) || checkin.stress_level < 1 || checkin.stress_level > 5
      || !Number.isInteger(checkin.movement_minutes) || checkin.movement_minutes < 0
      || !Number.isInteger(checkin.focus_level) || checkin.focus_level < 1 || checkin.focus_level > 5) {
      throw new Error('Revisa los campos del check-in.');
    }
  }
}
