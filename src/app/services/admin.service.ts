import { Injectable, inject, signal } from '@angular/core';
import axios from 'axios';
import { Preferences } from '@capacitor/preferences';
import { ApiConfigService } from './api-config.service';
import { ApiStatusService } from './api-status.service';
import { NetworkService } from './network.service';

const ADMIN_CACHE_KEY = 'admin_dashboard_cache_v1';

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: 'ADMIN' | 'USER';
  is_active: boolean | number;
  created_at: string;
}

export interface AdminRecord {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  user_role: 'ADMIN' | 'USER';
  energy: string;
  slept_well: boolean | number;
  mood: number;
  stress_level: number;
  focus_level: number;
  study_performance: number | null;
  created_at: string;
}

export interface AdminDashboard {
  users: AdminUser[];
  records: AdminRecord[];
  stats: {
    total_users: number;
    total_checkins: number;
    total_study_records: number;
    average_mood: number;
    average_study_performance: number;
  };
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly apiConfig = inject(ApiConfigService);
  private readonly apiStatus = inject(ApiStatusService);
  private readonly networkService = inject(NetworkService);

  readonly isUsingCache = signal(false);

  async getDashboard(): Promise<AdminDashboard> {
    await this.apiConfig.initialize();
    const endpoint = this.apiConfig.endpoint('admin_dashboard.php');

    if (!this.networkService.isOnline()) {
      const cached = await this.readCache();
      if (cached) {
        this.isUsingCache.set(true);
        return cached;
      }
      throw new Error('Sin conexión a Internet y no existe copia en caché del panel administrativo.');
    }

    const { value: token } = await Preferences.get({ key: 'auth_token' });
    this.apiStatus.start('Panel administrativo', 'GET', endpoint, {});
    try {
      const response = await axios.get<{ ok: boolean; message?: string } & AdminDashboard>(endpoint, {
        headers: token ? {
          Authorization: `Bearer ${token}`,
          'X-Auth-Token': token,
        } : undefined,
        timeout: 8000,
      });
      if (!response.data.ok) throw new Error(response.data.message || 'No se pudo cargar el panel.');
      this.apiStatus.success(response.data);
      this.networkService.reportNetworkSuccess();
      this.isUsingCache.set(false);
      void this.saveCache(response.data);
      return response.data;
    } catch (error) {
      this.apiStatus.failure(error);
      if (axios.isAxiosError(error) && (error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED')) {
        this.networkService.reportNetworkFailure('No se pudo conectar al servidor desde el panel administrativo.');
      }
      const cached = await this.readCache();
      if (cached) {
        this.isUsingCache.set(true);
        return cached;
      }
      throw new Error(axios.isAxiosError(error) && error.response?.data?.message
        ? error.response.data.message
        : error instanceof Error ? error.message : 'No se pudo cargar el panel administrativo.');
    }
  }

  private async saveCache(dashboard: AdminDashboard): Promise<void> {
    try {
      const payload: AdminDashboard = {
        users: (dashboard.users ?? []).slice(0, 100),
        records: (dashboard.records ?? []).slice(0, 100),
        stats: dashboard.stats,
      };
      await Preferences.set({ key: ADMIN_CACHE_KEY, value: JSON.stringify(payload) });
    } catch {
      // Ignore storage quota errors
    }
  }

  private async readCache(): Promise<AdminDashboard | null> {
    try {
      const raw = await Preferences.get({ key: ADMIN_CACHE_KEY });
      if (!raw.value) return null;
      return JSON.parse(raw.value) as AdminDashboard;
    } catch {
      return null;
    }
  }
}
