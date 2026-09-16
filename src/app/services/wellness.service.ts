import { Injectable } from '@angular/core';
import axios, { AxiosError } from 'axios';
import { Preferences } from '@capacitor/preferences';

const SAVE_URL = 'http://localhost/ionic_api/save_checkin.php';
const HISTORY_URL = 'http://localhost/ionic_api/checkin_history.php';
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
  async createCheckin(checkin: Checkin): Promise<number> {
    try {
      const response = await axios.post<ApiResponse>(SAVE_URL, checkin, {
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.data.ok) throw new Error(response.data.message || 'No se pudo guardar el check-in.');
      return response.data.id ?? 0;
    } catch (error) {
      throw new Error(this.extractErrorMessage(error));
    }
  }

  async getHistory(userId: number, from?: string, to?: string): Promise<Checkin[]> {
    try {
      const response = await axios.get<ApiResponse>(HISTORY_URL, { params: { user_id: userId, from, to } });
      if (!response.data.ok) throw new Error(response.data.message || 'No se pudo cargar el historial.');
      const history = response.data.history ?? [];
      await this.saveCachedHistory(userId, history);
      return history;
    } catch (error) {
      throw new Error(this.extractErrorMessage(error));
    }
  }

  async getCachedHistory(userId: number): Promise<Checkin[]> {
    const result = await Preferences.get({ key: `${CACHE_PREFIX}${userId}` });
    if (!result.value) return [];
    try {
      return JSON.parse(result.value) as Checkin[];
    } catch {
      return [];
    }
  }

  private async saveCachedHistory(userId: number, history: Checkin[]): Promise<void> {
    await Preferences.set({ key: `${CACHE_PREFIX}${userId}`, value: JSON.stringify(history.slice(-30)) });
  }

  private extractErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<ApiResponse>;
      if (axiosError.response?.data?.message) return axiosError.response.data.message;
      if (axiosError.code === 'ERR_NETWORK') return 'No se pudo conectar con el servidor. Se mostrará el historial local.';
    }
    return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
  }
}