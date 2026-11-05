import { Injectable, computed, signal } from '@angular/core';

export type SyncState = 'online' | 'offline' | 'syncing';

@Injectable({
  providedIn: 'root'
})
export class NetworkService {
  private readonly browserOnline = signal<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  readonly isSimulatedOffline = signal<boolean>(false);
  readonly isOnline = computed<boolean>(() => this.browserOnline() && !this.isSimulatedOffline());
  readonly syncState = signal<SyncState>(this.isOnline() ? 'online' : 'offline');
  readonly pendingCount = signal<number>(0);
  readonly lastSyncAt = signal<string | null>(null);
  readonly lastConnectionError = signal<string | null>(null);

  private readonly onlineListeners = new Set<() => void | Promise<void>>();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.handleBrowserConnectionChange(true));
      window.addEventListener('offline', () => this.handleBrowserConnectionChange(false));
    }
  }

  onReconnect(callback: () => void | Promise<void>): () => void {
    this.onlineListeners.add(callback);
    return () => this.onlineListeners.delete(callback);
  }

  setSyncState(state: SyncState): void {
    this.syncState.set(state);
    if (state === 'online') {
      this.lastSyncAt.set(new Date().toISOString());
      this.lastConnectionError.set(null);
    }
  }

  setPendingCount(count: number): void {
    this.pendingCount.set(count);
  }

  /**
   * Permite activar o desactivar el modo sin conexión simulado para realizar
   * pruebas de funcionamiento offline sin desconectar la red del dispositivo.
   */
  toggleSimulatedOffline(): void {
    this.setSimulatedOffline(!this.isSimulatedOffline());
  }

  setSimulatedOffline(offline: boolean): void {
    if (this.isSimulatedOffline() === offline) return;
    this.isSimulatedOffline.set(offline);
    if (offline) {
      this.syncState.set('offline');
      this.lastConnectionError.set('Modo de prueba sin conexión activado manualmente.');
    } else if (this.browserOnline()) {
      this.lastConnectionError.set(null);
      this.syncState.set('syncing');
      void this.triggerReconnectListeners();
    }
  }

  /**
   * Notifica un fallo de red detectado al intentar consumir un endpoint (REST o GraphQL).
   */
  reportNetworkFailure(reason?: string): void {
    this.lastConnectionError.set(
      reason || 'No fue posible establecer comunicación con el servidor.'
    );
    if (!this.isOnline()) {
      this.syncState.set('offline');
    }
  }

  /**
   * Notifica que una petición al servidor respondió correctamente.
   */
  reportNetworkSuccess(): void {
    this.lastConnectionError.set(null);
    this.lastSyncAt.set(new Date().toISOString());
    if (this.isOnline() && this.syncState() !== 'syncing') {
      this.syncState.set('online');
    }
  }

  /**
   * Fuerza la ejecución de los listeners de sincronización manualmente.
   */
  async forceSync(): Promise<void> {
    if (!this.isOnline()) return;
    this.syncState.set('syncing');
    await this.triggerReconnectListeners();
  }

  private handleBrowserConnectionChange(online: boolean): void {
    this.browserOnline.set(online);
    if (!online || this.isSimulatedOffline()) {
      this.syncState.set('offline');
      if (!online) {
        this.lastConnectionError.set('El dispositivo perdió la conexión a Internet.');
      }
    } else {
      this.lastConnectionError.set(null);
      this.syncState.set('syncing');
      void this.triggerReconnectListeners();
    }
  }

  private async triggerReconnectListeners(): Promise<void> {
    for (const listener of this.onlineListeners) {
      try {
        await listener();
      } catch (err) {
        console.error('Error ejecutando listener de reconexión:', err);
      }
    }
    this.syncState.set(this.isOnline() ? 'online' : 'offline');
    if (this.isOnline()) {
      this.lastSyncAt.set(new Date().toISOString());
    }
  }
}
