import { TestBed } from '@angular/core/testing';
import { ContextRulesService } from './context-rules.service';
import { NetworkService } from './network.service';

describe('ContextRulesService (Reglas de Comportamiento por Contexto)', () => {
  let service: ContextRulesService;
  let networkService: NetworkService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ContextRulesService, NetworkService],
    });
    service = TestBed.inject(ContextRulesService);
    networkService = TestBed.inject(NetworkService);
    networkService.setSimulatedOffline(false);
    service.setSimulatedZone(null);
  });

  it('Escenario 1 (Regla R1): Dentro de Zona Base + Con Internet + En reposo habilita nube completa y recomienda estiramiento', () => {
    service.setZoneStatus('in-base');
    networkService.setSimulatedOffline(false);
    service.setActivityLevel('resting');

    const behavior = service.behavior();

    expect(behavior.ruleId).toBe('R1');
    expect(behavior.mode).toBe('full-cloud');
    expect(behavior.autoSyncEnabled).toBeTrue();
    expect(behavior.cloudEvidenceEnabled).toBeTrue();
    expect(behavior.offlineQueueEnabled).toBeFalse();
    expect(behavior.recommendedExercise).toBe('stretching');
  });

  it('Escenario 2 (Regla R2): Dentro de Zona Base + Sin Internet deshabilita nube y activa cola offline local', () => {
    service.setZoneStatus('in-base');
    networkService.setSimulatedOffline(true);
    service.setActivityLevel('resting');

    const behavior = service.behavior();

    expect(behavior.ruleId).toBe('R2');
    expect(behavior.mode).toBe('offline-queue');
    expect(behavior.autoSyncEnabled).toBeFalse();
    expect(behavior.cloudEvidenceEnabled).toBeFalse();
    expect(behavior.offlineQueueEnabled).toBeTrue();
    expect(behavior.recommendedExercise).toBe('breathing');
  });

  it('Escenario 3 (Regla R3): Fuera de Zona Base + Con Internet + En movimiento activa modo ahorro de datos y pausa visual', () => {
    service.setZoneStatus('outside-base');
    networkService.setSimulatedOffline(false);
    service.setActivityLevel('moving');

    const behavior = service.behavior();

    expect(behavior.ruleId).toBe('R3');
    expect(behavior.mode).toBe('light-mobility');
    expect(behavior.autoSyncEnabled).toBeTrue();
    expect(behavior.cloudEvidenceEnabled).toBeFalse();
    expect(behavior.offlineQueueEnabled).toBeFalse();
    expect(behavior.recommendedExercise).toBe('visual');
  });

  it('Escenario 4 (Regla R4 Fallback): Sin Zona Base configurada o Fuera de Zona sin Internet opera en modo autónomo local', () => {
    service.setZoneStatus('no-base');
    networkService.setSimulatedOffline(false);

    let behavior = service.behavior();
    expect(behavior.ruleId).toBe('R4');
    expect(behavior.mode).toBe('autonomous-local');
    expect(behavior.autoSyncEnabled).toBeFalse();
    expect(behavior.offlineQueueEnabled).toBeTrue();

    service.setZoneStatus('outside-base');
    networkService.setSimulatedOffline(true);
    behavior = service.behavior();
    expect(behavior.ruleId).toBe('R4');
    expect(behavior.cloudEvidenceEnabled).toBeFalse();
    expect(behavior.offlineQueueEnabled).toBeTrue();
  });

  it('Escenario 5 (Transición reactiva): Cambia automáticamente de R1 a R2 al perder la conexión y vuelve a R1 al reconectar', () => {
    service.setZoneStatus('in-base');
    networkService.setSimulatedOffline(false);
    expect(service.behavior().ruleId).toBe('R1');

    networkService.setSimulatedOffline(true);
    expect(service.behavior().ruleId).toBe('R2');
    expect(service.behavior().offlineQueueEnabled).toBeTrue();

    networkService.setSimulatedOffline(false);
    expect(service.behavior().ruleId).toBe('R1');
    expect(service.behavior().cloudEvidenceEnabled).toBeTrue();
  });
});
