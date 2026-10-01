import { Injectable, signal } from '@angular/core';
import { Storage } from '@ionic/storage-angular';
import axios, { AxiosError } from 'axios';
import { Preferences } from '@capacitor/preferences';
import { ApiConfigService } from './api-config.service';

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
}

@Injectable({ providedIn: 'root' })
export class WellnessService {
  private readonly storageReady: Promise<Storage>;
  readonly isOnline = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly isUsingCachedHistory = signal(false);


  constructor(private readonly storage: Storage, private readonly apiConfig: ApiConfigService) {
    this.storageReady = this.storage.create();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
    }
  }

  async createCheckin(checkin: Checkin): Promise<number> {
    const localId = Date.now();
    const storage = await this.storageReady;
    await storage.set(String(localId), { ...checkin, id: localId, created_at: new Date().toISOString() });
    return localId;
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

    const storage = await this.storageReady;
    const existingCheckin = await this.getCheckinById(checkin.id);
    if (!existingCheckin) throw new Error('No se encontró el check-in que se quiere actualizar.');

    const updatedCheckin = { ...existingCheckin, ...checkin, id: checkin.id };
    await storage.set(String(checkin.id), updatedCheckin);
    return updatedCheckin;
  }

  async deleteCheckin(id: number): Promise<void> {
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
      const response = await axios.get<ApiResponse>(this.apiConfig.endpoint('checkin_history.php'), {
        params: { user_id: userId, from, to },
        timeout: 2000,
      });
      if (!response.data.ok) throw new Error(response.data.message || 'No se pudo cargar el historial.');
      const history = response.data.history ?? [];
      await this.saveCachedHistory(userId, history);
      this.isUsingCachedHistory.set(false);
      return history;
    } catch (error) {
      const cachedHistory = await this.readCachedHistory(userId);
      if (cachedHistory !== null) {
        this.isUsingCachedHistory.set(true);
        return cachedHistory;
      }
      throw new Error(this.extractErrorMessage(error));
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

  private extractErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<ApiResponse>;
      if (axiosError.response?.data?.message) return axiosError.response.data.message;
      if (axiosError.code === 'ERR_NETWORK') return 'No se pudo conectar con el servidor. Se mostrará el historial local.';
    }
    return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
  }
}