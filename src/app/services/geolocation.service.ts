import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Geolocation, PermissionStatus, Position } from '@capacitor/geolocation';
import { Preferences } from '@capacitor/preferences';

export type GeoPermissionState = 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' | 'unknown';

export type GeoErrorCode =
  | 'permission-denied'
  | 'position-unavailable'
  | 'timeout'
  | 'unsupported'
  | 'unknown';

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export interface GeoErrorInfo {
  code: GeoErrorCode;
  title: string;
  message: string;
  canRetry: boolean;
  needsSettings: boolean;
}

export interface BaseZone {
  label: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  savedAt: number;
}

export interface PauseLocationContext {
  coords: GeoCoordinates;
  zoneStatus: 'in-base' | 'outside-base' | 'no-base';
  zoneLabel: string;
  distanceMeters: number | null;
}

export interface ActiveBreakRecord {
  id: string;
  exerciseId: string;
  exerciseTitle: string;
  durationSeconds: number;
  completedAt: number;
  location: PauseLocationContext | null;
  mediaDataUrl: string | null;
  mediaType: 'photo' | 'video' | null;
  appliedRuleId?: string;
  syncMode?: string;
}

const BASE_ZONE_KEY = 'pausa_base_zone_v1';
const BREAK_HISTORY_KEY = 'pausa_active_break_history_v1';
const MAX_HISTORY_ITEMS = 20;

@Injectable({ providedIn: 'root' })
export class GeolocationService {
  /**
   * Consulta el estado actual del permiso de ubicación sin lanzar el diálogo nativo.
   */
  public async checkPermission(): Promise<GeoPermissionState> {
    if (!this.isGeolocationSupported()) {
      return 'denied';
    }

    if (Capacitor.isNativePlatform()) {
      const status: PermissionStatus = await Geolocation.checkPermissions();
      return status.location ?? status.coarseLocation ?? 'unknown';
    }

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const result = await navigator.permissions.query({ name: 'geolocation' });
        return result.state as GeoPermissionState;
      } catch {
        return 'prompt';
      }
    }

    return 'prompt';
  }

  /**
   * Solicita permisos de ubicación de forma explícita en plataformas nativas
   * o mediante una lectura controlada en web.
   */
  public async requestPermission(): Promise<GeoPermissionState> {
    if (!this.isGeolocationSupported()) {
      return 'denied';
    }

    if (Capacitor.isNativePlatform()) {
      const status = await Geolocation.requestPermissions({
        permissions: ['location', 'coarseLocation'],
      });
      return status.location ?? status.coarseLocation ?? 'denied';
    }

    return this.checkPermission();
  }

  /**
   * Obtiene la posición actual con alta precisión y fallback automático si expira el tiempo.
   */
  public async getCurrentCoordinates(): Promise<{
    coords?: GeoCoordinates;
    error?: GeoErrorInfo;
  }> {
    if (!this.isGeolocationSupported()) {
      return { error: this.buildError('unsupported') };
    }

    try {
      const currentPermission = await this.checkPermission();
      if (currentPermission === 'denied') {
        return { error: this.buildError('permission-denied') };
      }

      if (
        Capacitor.isNativePlatform() &&
        (currentPermission === 'prompt' || currentPermission === 'prompt-with-rationale' || currentPermission === 'unknown')
      ) {
        const requested = await this.requestPermission();
        if (requested === 'denied') {
          return { error: this.buildError('permission-denied') };
        }
      }

      const position = await this.fetchPositionWithFallback();
      return {
        coords: {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy ?? 0),
          timestamp: position.timestamp || Date.now(),
        },
      };
    } catch (rawError) {
      return { error: this.mapError(rawError) };
    }
  }

  public async getBaseZone(): Promise<BaseZone | null> {
    const { value } = await Preferences.get({ key: BASE_ZONE_KEY });
    if (!value) {
      return null;
    }
    try {
      return JSON.parse(value) as BaseZone;
    } catch {
      return null;
    }
  }

  public async saveBaseZone(zone: BaseZone): Promise<void> {
    await Preferences.set({
      key: BASE_ZONE_KEY,
      value: JSON.stringify(zone),
    });
  }

  public async clearBaseZone(): Promise<void> {
    await Preferences.remove({ key: BASE_ZONE_KEY });
  }

  /**
   * Evalúa el contexto geográfico de la pausa respecto a la zona base configurada.
   */
  public evaluateLocationContext(coords: GeoCoordinates, baseZone: BaseZone | null): PauseLocationContext {
    if (!baseZone) {
      return {
        coords,
        zoneStatus: 'no-base',
        zoneLabel: 'Ubicación verificada (sin zona base)',
        distanceMeters: null,
      };
    }

    const distanceMeters = Math.round(
      this.calculateHaversineMeters(
        coords.latitude,
        coords.longitude,
        baseZone.latitude,
        baseZone.longitude
      )
    );

    const insideBase = distanceMeters <= baseZone.radiusMeters;
    return {
      coords,
      zoneStatus: insideBase ? 'in-base' : 'outside-base',
      zoneLabel: insideBase
        ? `En tu zona base: ${baseZone.label}`
        : `Fuera de ${baseZone.label}`,
      distanceMeters,
    };
  }

  public async getBreakHistory(): Promise<ActiveBreakRecord[]> {
    const { value } = await Preferences.get({ key: BREAK_HISTORY_KEY });
    if (!value) {
      return [];
    }
    try {
      return JSON.parse(value) as ActiveBreakRecord[];
    } catch {
      return [];
    }
  }

  public async saveBreakRecord(record: ActiveBreakRecord): Promise<ActiveBreakRecord[]> {
    const current = await this.getBreakHistory();
    const updated = [record, ...current].slice(0, MAX_HISTORY_ITEMS);
    await Preferences.set({
      key: BREAK_HISTORY_KEY,
      value: JSON.stringify(updated),
    });
    return updated;
  }

  public formatDistance(meters: number | null): string {
    if (meters === null) {
      return '';
    }
    if (meters < 1000) {
      return `${meters} m`;
    }
    return `${(meters / 1000).toFixed(2)} km`;
  }

  public buildMapsUrl(latitude: number, longitude: number): string {
    return `https://www.google.com/maps?q=${latitude},${longitude}`;
  }

  /**
   * Calcula la distancia en metros entre dos coordenadas usando la fórmula de Haversine.
   */
  public calculateHaversineMeters(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const earthRadiusMeters = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthRadiusMeters * c;
  }

  private async fetchPositionWithFallback(): Promise<Position> {
    try {
      return await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000,
      });
    } catch (err) {
      const mapped = this.mapError(err);
      if (mapped.code === 'timeout') {
        // Reintento con menor precisión para evitar bloqueos en interiores
        return await Geolocation.getCurrentPosition({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000,
        });
      }
      throw err;
    }
  }

  private isGeolocationSupported(): boolean {
    if (Capacitor.isNativePlatform()) {
      return true;
    }
    return typeof navigator !== 'undefined' && 'geolocation' in navigator;
  }

  private mapError(rawError: unknown): GeoErrorInfo {
    const err = rawError as { code?: number | string; message?: string } | null;
    const msg = (err?.message ?? '').toLowerCase();
    const code = err?.code;

    if (code === 1 || msg.includes('denied') || msg.includes('permission')) {
      return this.buildError('permission-denied');
    }
    if (code === 2 || msg.includes('unavailable') || msg.includes('location services') || msg.includes('disabled')) {
      return this.buildError('position-unavailable');
    }
    if (code === 3 || msg.includes('timeout') || msg.includes('timed out')) {
      return this.buildError('timeout');
    }
    return this.buildError('unknown', err?.message);
  }

  private buildError(code: GeoErrorCode, detail?: string): GeoErrorInfo {
    switch (code) {
      case 'permission-denied':
        return {
          code,
          title: 'Permiso de ubicación rechazado',
          message:
            'No tenemos acceso a tu ubicación. Puedes habilitar el permiso desde la configuración del dispositivo o navegador y volver a intentarlo.',
          canRetry: true,
          needsSettings: true,
        };
      case 'position-unavailable':
        return {
          code,
          title: 'GPS no disponible',
          message:
            'Activa los servicios de ubicación (GPS) de tu dispositivo o verifica tu señal para obtener las coordenadas.',
          canRetry: true,
          needsSettings: true,
        };
      case 'timeout':
        return {
          code,
          title: 'Tiempo de espera agotado',
          message:
            'La señal GPS tardó demasiado en responder. Intenta acercarte a una ventana o vuelve a intentarlo.',
          canRetry: true,
          needsSettings: false,
        };
      case 'unsupported':
        return {
          code,
          title: 'Geolocalización no compatible',
          message:
            'Este entorno no soporta geolocalización o requiere conexión segura (HTTPS).',
          canRetry: false,
          needsSettings: false,
        };
      default:
        return {
          code: 'unknown',
          title: 'Error al obtener ubicación',
          message: detail || 'Ocurrió un problema inesperado al consultar el GPS. Puedes continuar tu pausa sin ubicación.',
          canRetry: true,
          needsSettings: false,
        };
    }
  }
}
