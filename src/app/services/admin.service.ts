import { Injectable, inject } from '@angular/core';
import axios from 'axios';
import { Preferences } from '@capacitor/preferences';
import { ApiConfigService } from './api-config.service';
import { ApiStatusService } from './api-status.service';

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

  async getDashboard(): Promise<AdminDashboard> {
    await this.apiConfig.initialize();
    const endpoint = this.apiConfig.endpoint('admin_dashboard.php');
    const { value: token } = await Preferences.get({ key: 'auth_token' });
    this.apiStatus.start('Panel administrativo', 'GET', endpoint, {});
    try {
      const response = await axios.get<{ ok: boolean; message?: string } & AdminDashboard>(endpoint, {
        headers: token ? {
          Authorization: `Bearer ${token}`,
          'X-Auth-Token': token,
        } : undefined,
        timeout: 10000,
      });
      if (!response.data.ok) throw new Error(response.data.message || 'No se pudo cargar el panel.');
      this.apiStatus.success(response.data);
      return response.data;
    } catch (error) {
      this.apiStatus.failure(error);
      throw new Error(axios.isAxiosError(error) && error.response?.data?.message
        ? error.response.data.message
        : error instanceof Error ? error.message : 'No se pudo cargar el panel administrativo.');
    }
  }
}
