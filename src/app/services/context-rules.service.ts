import { Injectable, computed, inject, signal } from '@angular/core';
import { NetworkService } from './network.service';
import { PauseLocationContext } from './geolocation.service';

export type ContextZoneStatus = PauseLocationContext['zoneStatus'];
export type ActivityLevel = 'resting' | 'moving';
export type ContextRuleId = 'R1' | 'R2' | 'R3' | 'R4';
export type ContextMode =
  | 'full-cloud'
  | 'offline-queue'
  | 'light-mobility'
  | 'autonomous-local';
export type RecommendedExerciseId = 'breathing' | 'stretching' | 'visual';

export interface ContextSnapshot {
  zoneStatus: ContextZoneStatus;
  isOnline: boolean;
  activityLevel: ActivityLevel;
}

export interface ContextBehavior {
  ruleId: ContextRuleId;
  ruleName: string;
  mode: ContextMode;
  summary: string;
  autoSyncEnabled: boolean;
  cloudEvidenceEnabled: boolean;
  offlineQueueEnabled: boolean;
  recommendedExercise: RecommendedExerciseId;
  recommendationReason: string;
  badgeColor: 'success' | 'warning' | 'primary' | 'medium';
}

/**
 * Evalúa las variables de contexto (zona geográfica, conectividad y nivel de actividad)
 * y determina el comportamiento adaptativo de la aplicación mediante reglas de decisión.
 */
@Injectable({
  providedIn: 'root',
})
export class ContextRulesService {
  private readonly networkService = inject(NetworkService);

  /** Estado actual de la zona geográfica respecto a la Zona Base del usuario. */
  readonly zoneStatus = signal<ContextZoneStatus>('no-base');

  /** Nivel de actividad física detectado o simulado (reposo vs. en movimiento). */
  readonly activityLevel = signal<ActivityLevel>('resting');

  /** Anulación opcional de conectividad para pruebas de escenarios sin afectar el navegador. */
  readonly simulatedZoneOverride = signal<ContextZoneStatus | null>(null);

  /** Snapshot reactivo de las variables de contexto activas. */
  readonly context = computed<ContextSnapshot>(() => ({
    zoneStatus: this.simulatedZoneOverride() ?? this.zoneStatus(),
    isOnline: this.networkService.isOnline(),
    activityLevel: this.activityLevel(),
  }));

  /** Resultado reactivo de evaluar las reglas de decisión sobre el contexto actual. */
  readonly behavior = computed<ContextBehavior>(() =>
    this.evaluateRules(this.context())
  );

  /**
   * Actualiza la variable de contexto de zona geográfica a partir de GeolocationService.
   */
  setZoneStatus(status: ContextZoneStatus): void {
    this.zoneStatus.set(status);
  }

  /**
   * Actualiza la variable de contexto de actividad física (reposo o movimiento).
   */
  setActivityLevel(level: ActivityLevel): void {
    this.activityLevel.set(level);
  }

  /**
   * Permite simular temporalmente la zona geográfica para probar escenarios de contexto.
   * Pasar `null` restaura el valor real reportado por el GPS.
   */
  setSimulatedZone(status: ContextZoneStatus | null): void {
    this.simulatedZoneOverride.set(status);
  }

  /**
   * Función pura de evaluación de reglas de decisión:
   * - R1: En Zona Base + Con Internet -> Modo Completo en la Nube.
   * - R2: En Zona Base + Sin Internet -> Modo Cola Offline.
   * - R3: Fuera de Zona Base + Con Internet -> Modo Movilidad Ligera (ahorro de datos).
   * - R4 (Fallback): Sin Zona Base o Fuera de Zona sin Internet -> Modo Autónomo Local.
   */
  evaluateRules(ctx: ContextSnapshot): ContextBehavior {
    // Regla 1: Dentro de Zona Base y con conexión a Internet
    if (ctx.zoneStatus === 'in-base' && ctx.isOnline) {
      const isResting = ctx.activityLevel === 'resting';
      return {
        ruleId: 'R1',
        ruleName: 'Modo Completo en Zona Base',
        mode: 'full-cloud',
        summary:
          'Estás en tu Zona Base y con Internet. Se habilita sincronización automática y subida de evidencia multimedia.',
        autoSyncEnabled: true,
        cloudEvidenceEnabled: true,
        offlineQueueEnabled: false,
        recommendedExercise: isResting ? 'stretching' : 'breathing',
        recommendationReason: isResting
          ? 'Detectado reposo prolongado en zona base: se sugiere estiramiento.'
          : 'Detectado movimiento en zona base: se sugiere respiración guiada.',
        badgeColor: 'success',
      };
    }

    // Regla 2: Dentro de Zona Base pero sin conexión a Internet
    if (ctx.zoneStatus === 'in-base' && !ctx.isOnline) {
      return {
        ruleId: 'R2',
        ruleName: 'Modo Offline en Zona Base',
        mode: 'offline-queue',
        summary:
          'Estás en tu Zona Base sin Internet. Las pausas y evidencias se guardan en cola local para sincronizarse al volver la red.',
        autoSyncEnabled: false,
        cloudEvidenceEnabled: false,
        offlineQueueEnabled: true,
        recommendedExercise: 'breathing',
        recommendationReason:
          'Sin conexión disponible: se prioriza respiración guiada 100% local.',
        badgeColor: 'warning',
      };
    }

    // Regla 3: Fuera de Zona Base pero con conexión a Internet
    if (ctx.zoneStatus === 'outside-base' && ctx.isOnline) {
      const isMoving = ctx.activityLevel === 'moving';
      return {
        ruleId: 'R3',
        ruleName: 'Modo Movilidad (Ahorro de Datos)',
        mode: 'light-mobility',
        summary:
          'Estás fuera de tu Zona Base con Internet. Se sincronizan métricas ligeras y se bloquea la subida pesada de multimedia.',
        autoSyncEnabled: true,
        cloudEvidenceEnabled: false,
        offlineQueueEnabled: false,
        recommendedExercise: isMoving ? 'visual' : 'breathing',
        recommendationReason: isMoving
          ? 'En desplazamiento fuera de zona: se recomienda pausa visual breve.'
          : 'Detenido fuera de zona: se recomienda respiración guiada.',
        badgeColor: 'primary',
      };
    }

    // Regla 4 (Fallback): Sin Zona Base configurada o Fuera de Zona sin Internet
    return {
      ruleId: 'R4',
      ruleName: 'Modo Autónomo Local',
      mode: 'autonomous-local',
      summary:
        ctx.zoneStatus === 'no-base'
          ? 'No hay Zona Base configurada. La app opera en modo local seguro hasta que definas tu zona.'
          : 'Fuera de Zona Base y sin Internet. Operación 100% local con resguardo en cola pendiente.',
      autoSyncEnabled: false,
      cloudEvidenceEnabled: false,
      offlineQueueEnabled: true,
      recommendedExercise: 'visual',
      recommendationReason:
        'Contexto sin zona o sin red: se sugiere pausa visual rápida sin dependencias externas.',
      badgeColor: 'medium',
    };
  }
}
