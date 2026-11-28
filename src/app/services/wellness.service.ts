import { Injectable, inject, signal } from '@angular/core';
import { Storage } from '@ionic/storage-angular';
import { Preferences } from '@capacitor/preferences';
import { ApiConfigService } from './api-config.service';
import { RestApiService } from './rest-api.service';
import { NetworkService } from './network.service';

const CACHE_PREFIX = 'wellness_history_';
const PENDING_QUEUE_KEY = 'wellness_pending_queue';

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
  _synced?: boolean;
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
  public readonly networkService = inject(NetworkService);
  private readonly storageReady: Promise<Storage>;
  readonly isOnline = this.networkService.isOnline;
  readonly isUsingCachedHistory = signal(false);
  private syncPromise: Promise<void> | null = null;

  constructor() {
    this.storageReady = this.storage.create();
    this.initQueueAndListeners();
  }

  private async initQueueAndListeners(): Promise<void> {
    await this.storageReady;
    await this.updatePendingCount();

    // Cuando se recupere la conexión, intentar sincronizar automáticamente
    this.networkService.onReconnect(async () => {
      await this.syncPendingCheckins();
    });
  }

  async createCheckin(checkin: Checkin): Promise<number> {
    const isConnected = this.networkService.isOnline();
    const savedCheckin: Checkin = {
      ...checkin,
      id: Date.now(),
      created_at: new Date().toISOString(),
      _synced: false,
    };

    if (isConnected) {
      try {
        await this.apiConfig.initialize();
        const { value: token } = await Preferences.get({ key: 'auth_token' });
        const response = await this.restApi.post<ApiResponse>('save_checkin.php', checkin, {
          headers: this.authHeaders(token),
        });
        if (response.ok && response.id) {
          savedCheckin.id = response.id;
          savedCheckin._synced = true;
        } else {
          await this.addToPendingQueue(savedCheckin);
        }
      } catch (error) {
        console.warn('Fallo al conectar con la API, encolando localmente:', error);
        await this.addToPendingQueue(savedCheckin);
      }
    } else {
      // Sin conexión: guardar directamente en cola de pendientes
      await this.addToPendingQueue(savedCheckin);
    }

    const storage = await this.storageReady;
    await storage.set(String(savedCheckin.id), savedCheckin);
    await this.upsertInCachedHistory(savedCheckin.user_id, savedCheckin);
    return savedCheckin.id ?? 0;
  }

  async syncPendingCheckins(): Promise<void> {
    if (this.syncPromise) {
      return this.syncPromise;
    }

    this.syncPromise = this.performPendingSync().finally(() => {
      this.syncPromise = null;
    });
    return this.syncPromise;
  }

  private async performPendingSync(): Promise<void> {
    const queue = await this.getPendingQueue();
    if (queue.length === 0) return;

    this.networkService.setSyncState('syncing');

    const syncedLocalIds = new Set<number>();
    const failedIds = new Map<number, Checkin>();
    await this.apiConfig.initialize();
    const { value: token } = await Preferences.get({ key: 'auth_token' });

    for (const checkin of queue) {
      try {
        const response = await this.restApi.post<ApiResponse>('save_checkin.php', checkin, {
          headers: this.authHeaders(token),
        });
        if (response.ok && response.id) {
          const storage = await this.storageReady;
          const updated: Checkin = { ...checkin, id: response.id, _synced: true };
          if (checkin.id !== undefined) {
            syncedLocalIds.add(checkin.id);
            await storage.remove(String(checkin.id));
            await this.removeFromCachedHistory(checkin.user_id, checkin.id);
          }
          await storage.set(String(response.id), updated);
          await this.upsertInCachedHistory(updated.user_id, updated);
        } else if (checkin.id !== undefined) {
          failedIds.set(checkin.id, checkin);
        }
      } catch {
        if (checkin.id !== undefined) {
          failedIds.set(checkin.id, checkin);
        }
      }
    }

    // Re-read current queue so items added mid-flight are preserved
    const latestQueue = await this.getPendingQueue();
    const mergedMap = new Map<number, Checkin>(failedIds);
    for (const item of latestQueue) {
      if (item.id !== undefined && !syncedLocalIds.has(item.id)) {
        mergedMap.set(item.id, item);
      }
    }
    const remainingQueue = Array.from(mergedMap.values());

    await Preferences.set({
      key: PENDING_QUEUE_KEY,
      value: JSON.stringify(remainingQueue),
    });
    this.networkService.setPendingCount(remainingQueue.length);
    this.networkService.setSyncState(this.networkService.isOnline() ? 'online' : 'offline');
  }

  private async addToPendingQueue(checkin: Checkin): Promise<void> {
    const queue = await this.getPendingQueue();
    const filtered = queue.filter((item) => item.id !== checkin.id);
    filtered.push(checkin);
    await Preferences.set({
      key: PENDING_QUEUE_KEY,
      value: JSON.stringify(filtered),
    });
    this.networkService.setPendingCount(filtered.length);
  }

  private async removeFromPendingQueue(id: number): Promise<void> {
    const queue = await this.getPendingQueue();
    const filtered = queue.filter((item) => item.id !== id);
    if (filtered.length !== queue.length) {
      await Preferences.set({
        key: PENDING_QUEUE_KEY,
        value: JSON.stringify(filtered),
      });
      this.networkService.setPendingCount(filtered.length);
    }
  }

  private async getPendingQueue(): Promise<Checkin[]> {
    const result = await Preferences.get({ key: PENDING_QUEUE_KEY });
    if (!result.value) return [];
    try {
      return JSON.parse(result.value) as Checkin[];
    } catch {
      return [];
    }
  }

  private async updatePendingCount(): Promise<void> {
    const queue = await this.getPendingQueue();
    this.networkService.setPendingCount(queue.length);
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

    const storage = await this.storageReady;

    if (!this.isOnline() || existingCheckin._synced === false) {
      const localUpdated: Checkin = {
        ...existingCheckin,
        ...checkin,
        _synced: false,
      };
      await storage.set(String(checkin.id), localUpdated);
      await this.addToPendingQueue(localUpdated);
      await this.upsertInCachedHistory(localUpdated.user_id, localUpdated);
      return localUpdated;
    }

    try {
      await this.apiConfig.initialize();
      const { value: token } = await Preferences.get({ key: 'auth_token' });
      const response = await this.restApi.put<ApiResponse>('update_checkin.php', checkin, {
        headers: this.authHeaders(token),
      });
      if (!response.ok || !response.checkin) {
        throw new Error(response.message || 'No se pudo actualizar el check-in.');
      }
      const updatedCheckin: Checkin = { ...response.checkin, _synced: true };
      await storage.set(String(checkin.id), updatedCheckin);
      await this.upsertInCachedHistory(updatedCheckin.user_id, updatedCheckin);
      return updatedCheckin;
    } catch (error) {
      console.warn('Fallo al actualizar en servidor, guardando actualización en caché local:', error);
      const localUpdated: Checkin = {
        ...existingCheckin,
        ...checkin,
        _synced: false,
      };
      await storage.set(String(checkin.id), localUpdated);
      await this.addToPendingQueue(localUpdated);
      await this.upsertInCachedHistory(localUpdated.user_id, localUpdated);
      return localUpdated;
    }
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
    await this.upsertInCachedHistory(response.checkin.user_id, response.checkin);
    return response.checkin;
  }

  async deleteCheckin(id: number): Promise<void> {
    if (!Number.isInteger(id) || id < 1) throw new Error('El check-in necesita un id válido para eliminarse.');
    const existing = await this.getCheckinById(id);
    const storage = await this.storageReady;

    if (!this.isOnline() || existing?._synced === false) {
      await storage.remove(String(id));
      await this.removeFromPendingQueue(id);
      if (existing?.user_id) {
        await this.removeFromCachedHistory(existing.user_id, id);
      }
      return;
    }

    try {
      await this.apiConfig.initialize();
      const { value: token } = await Preferences.get({ key: 'auth_token' });
      const response = await this.restApi.delete<ApiResponse>('delete_checkin.php', {
        params: { id },
        headers: this.authHeaders(token),
      });
      if (!response.ok) throw new Error(response.message || 'No se pudo eliminar el check-in.');
    } catch (error) {
      console.warn('No se pudo eliminar en el servidor, eliminando del almacenamiento local:', error);
    }

    await storage.remove(String(id));
    await this.removeFromPendingQueue(id);
    if (existing?.user_id) {
      await this.removeFromCachedHistory(existing.user_id, id);
    }
  }

  async getHistory(userId: number, from?: string, to?: string): Promise<Checkin[]> {
    if (!this.isOnline()) {
      const fallback = await this.getOfflineFallbackHistory(userId);
      if (fallback !== null) {
        this.isUsingCachedHistory.set(true);
        return fallback;
      }
      throw new Error('No hay conexión a Internet y aún no existen registros en la caché local.');
    }

    try {
      await this.apiConfig.initialize();
      const { value: token } = await Preferences.get({ key: 'auth_token' });
      const response = await this.restApi.get<ApiResponse>('checkin_history.php', { user_id: userId, from, to }, {
        headers: this.authHeaders(token),
      });
      if (!response.ok) throw new Error(response.message || 'No se pudo cargar el historial.');
      const remoteHistory = (Array.isArray(response.history) ? response.history : []).map((item) => ({
        ...item,
        _synced: true,
      }));
      const pendingUserItems = (await this.getPendingQueue()).filter(
        (item) => Number(item.user_id) === Number(userId)
      );
      const merged = this.mergeCheckins(remoteHistory, pendingUserItems);
      this.isUsingCachedHistory.set(false);
      void this.saveCachedHistory(userId, merged).catch((cacheError: unknown) => {
        console.warn('No se pudo actualizar la caché del historial.', cacheError);
      });
      return merged;
    } catch (error) {
      const fallback = await this.getOfflineFallbackHistory(userId);
      if (fallback !== null) {
        this.isUsingCachedHistory.set(true);
        return fallback;
      }
      throw error instanceof Error ? error : new Error('No se pudo cargar el historial.');
    }
  }

  async getCachedHistory(userId: number): Promise<Checkin[]> {
    return (await this.getOfflineFallbackHistory(userId)) ?? [];
  }

  private async getOfflineFallbackHistory(userId: number): Promise<Checkin[] | null> {
    const cachedHistory = await this.readCachedHistory(userId);
    const localCheckins = (await this.getAllCheckins()).filter(
      (item) => Number(item.user_id) === Number(userId)
    );
    if (cachedHistory === null && localCheckins.length === 0) {
      return null;
    }
    return this.mergeCheckins(cachedHistory ?? [], localCheckins);
  }

  private mergeCheckins(primary: Checkin[], secondary: Checkin[]): Checkin[] {
    const byId = new Map<number, Checkin>();
    for (const item of [...primary, ...secondary]) {
      if (item.id !== undefined) {
        byId.set(Number(item.id), item);
      }
    }
    return Array.from(byId.values()).sort((a, b) => {
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return dateB - dateA;
    });
  }

  private async upsertInCachedHistory(userId: number, checkin: Checkin): Promise<void> {
    if (!userId) return;
    const current = (await this.readCachedHistory(userId)) ?? [];
    const merged = this.mergeCheckins(current, [checkin]);
    await this.saveCachedHistory(userId, merged);
  }

  private async removeFromCachedHistory(userId: number, checkinId: number): Promise<void> {
    if (!userId) return;
    const current = await this.readCachedHistory(userId);
    if (!current) return;
    const filtered = current.filter((item) => Number(item.id) !== Number(checkinId));
    await this.saveCachedHistory(userId, filtered);
  }

  private async saveCachedHistory(userId: number, history: Checkin[]): Promise<void> {
    await Preferences.set({ key: `${CACHE_PREFIX}${userId}`, value: JSON.stringify(history.slice(0, 50)) });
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
