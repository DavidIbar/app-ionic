import { TestBed } from '@angular/core/testing';
import { Storage } from '@ionic/storage-angular';
import { Preferences } from '@capacitor/preferences';
import { NetworkService } from './network.service';
import { WellnessService, Checkin } from './wellness.service';
import { RestApiService } from './rest-api.service';
import { ApiConfigService } from './api-config.service';

describe('Estrategia Sin Conexión y Caché (NetworkService + WellnessService)', () => {
  let networkService: NetworkService;
  let wellnessService: WellnessService;
  let restApiSpy: jasmine.SpyObj<RestApiService>;
  let apiConfigSpy: jasmine.SpyObj<ApiConfigService>;
  const memoryStore = new Map<string, unknown>();

  beforeEach(async () => {
    memoryStore.clear();
    await Preferences.clear();

    const storageStub = {
      create: jasmine.createSpy('create').and.callFake(async () => storageStub),
      get: jasmine.createSpy('get').and.callFake(async (k: string) => memoryStore.get(k) ?? null),
      set: jasmine.createSpy('set').and.callFake(async (k: string, v: unknown) => {
        memoryStore.set(k, v);
      }),
      remove: jasmine.createSpy('remove').and.callFake(async (k: string) => {
        memoryStore.delete(k);
      }),
      keys: jasmine.createSpy('keys').and.callFake(async () => Array.from(memoryStore.keys())),
    };

    restApiSpy = jasmine.createSpyObj<RestApiService>('RestApiService', [
      'get',
      'post',
      'put',
      'patch',
      'delete',
    ]);
    apiConfigSpy = jasmine.createSpyObj<ApiConfigService>('ApiConfigService', [
      'initialize',
      'endpoint',
    ]);
    apiConfigSpy.initialize.and.resolveTo();

    TestBed.configureTestingModule({
      providers: [
        NetworkService,
        WellnessService,
        { provide: Storage, useValue: storageStub },
        { provide: RestApiService, useValue: restApiSpy },
        { provide: ApiConfigService, useValue: apiConfigSpy },
      ],
    });

    networkService = TestBed.inject(NetworkService);
    wellnessService = TestBed.inject(WellnessService);
  });

  it('1. Detecta cambios de estado de conexión y permite simular modo sin conexión', () => {
    expect(networkService.isOnline()).toBeTrue();
    expect(networkService.syncState()).toBe('online');

    networkService.setSimulatedOffline(true);
    expect(networkService.isOnline()).toBeFalse();
    expect(networkService.syncState()).toBe('offline');
    expect(networkService.lastConnectionError()).toContain('Modo de prueba sin conexión');

    networkService.setSimulatedOffline(false);
    expect(networkService.isOnline()).toBeTrue();
  });

  it('2. Guarda check-ins en caché local y cola pendiente cuando no hay conexión', async () => {
    networkService.setSimulatedOffline(true);

    const sampleCheckin: Checkin = {
      user_id: 7,
      name: 'Estudiante Offline',
      email: 'offline@ejemplo.com',
      age: 21,
      role: 'USER',
      energy: 'high',
      slept_well: true,
      mood: 4,
      stress_level: 2,
      movement_minutes: 30,
      focus_level: 5,
      note: 'Prueba sin conexión',
      study_performance: 4,
    };

    const localId = await wellnessService.createCheckin(sampleCheckin);
    expect(localId).toBeGreaterThan(0);
    expect(restApiSpy.post).not.toHaveBeenCalled();
    expect(networkService.pendingCount()).toBe(1);

    const history = await wellnessService.getHistory(7);
    expect(wellnessService.isUsingCachedHistory()).toBeTrue();
    expect(history.length).toBe(1);
    expect(history[0].note).toBe('Prueba sin conexión');
    expect(history[0]._synced).toBeFalse();
  });

  it('3. Sincroniza automáticamente la cola pendiente al recuperar la conexión', async () => {
    networkService.setSimulatedOffline(true);

    const sampleCheckin: Checkin = {
      user_id: 7,
      name: 'Estudiante Offline',
      email: 'offline@ejemplo.com',
      age: 21,
      role: 'USER',
      energy: 'medium',
      slept_well: false,
      mood: 3,
      stress_level: 3,
      movement_minutes: 15,
      focus_level: 3,
      note: 'Sincronización al reconectar',
      study_performance: null,
    };

    await wellnessService.createCheckin(sampleCheckin);
    expect(networkService.pendingCount()).toBe(1);

    restApiSpy.post.and.resolveTo({ ok: true, id: 501 });

    // Reconectar y ejecutar sincronización concurrente para validar exclusión mutua
    networkService.setSimulatedOffline(false);
    await wellnessService.syncPendingCheckins();

    expect(restApiSpy.post).toHaveBeenCalledTimes(1);
    expect(restApiSpy.post).toHaveBeenCalledWith(
      'save_checkin.php',
      jasmine.objectContaining({ note: 'Sincronización al reconectar' }),
      jasmine.any(Object),
    );
    expect(networkService.pendingCount()).toBe(0);

    const syncedRecord = await wellnessService.getCheckinById(501);
    expect(syncedRecord).not.toBeNull();
    expect(syncedRecord?._synced).toBeTrue();
  });

  it('4. Evita envíos HTTP duplicados si syncPendingCheckins se dispara dos veces simultáneamente', async () => {
    networkService.setSimulatedOffline(true);
    await wellnessService.createCheckin({
      user_id: 7,
      name: 'Estudiante Offline',
      email: 'offline@ejemplo.com',
      age: 21,
      role: 'USER',
      energy: 'low',
      slept_well: true,
      mood: 2,
      stress_level: 4,
      movement_minutes: 10,
      focus_level: 2,
      note: 'Prueba concurrencia',
      study_performance: null,
    });

    restApiSpy.post.and.resolveTo({ ok: true, id: 777 });

    await Promise.all([
      wellnessService.syncPendingCheckins(),
      wellnessService.syncPendingCheckins(),
    ]);
    expect(restApiSpy.post).toHaveBeenCalledTimes(1);
    expect(networkService.pendingCount()).toBe(0);
  });
});
