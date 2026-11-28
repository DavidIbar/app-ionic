import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';

import { PausasActivasPage } from './pausas-activas.page';
import { GeolocationService } from '../services/geolocation.service';

describe('PausasActivasPage', () => {
  let component: PausasActivasPage;
  let fixture: ComponentFixture<PausasActivasPage>;

  beforeEach(async () => {
    jasmine.clock().install();

    await TestBed.configureTestingModule({
      imports: [PausasActivasPage],
      providers: [provideZonelessChangeDetection(), provideIonicAngular()],
    }).compileComponents();

    fixture = TestBed.createComponent(PausasActivasPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    component.ngOnDestroy();
    jasmine.clock().uninstall();
  });

  it('should create and expose the three active break exercises', () => {
    expect(component).toBeTruthy();
    expect(component.exercises.length).toBe(3);
    expect(component.exercises.map((e) => e.title)).toEqual([
      'Respiración guiada',
      'Estiramientos',
      'Descanso visual',
    ]);
  });

  it('should synchronize breathing phases (Inhala, Mantén, Exhala) while running', () => {
    component.startExercise();
    expect(component.status).toBe('running');
    expect(component.breathPhase).toBe('inhale');
    expect(component.activePromptTitle).toBe('Inhala');

    jasmine.clock().tick(4000);
    expect(component.breathPhase).toBe('hold');
    expect(component.activePromptTitle).toBe('Mantén');

    jasmine.clock().tick(2000);
    expect(component.breathPhase).toBe('exhale');
    expect(component.activePromptTitle).toBe('Exhala');
  });

  it('should start, pause, resume, and reset the timer without running duplicate intervals', () => {
    component.startExercise();
    jasmine.clock().tick(3000);
    expect(component.remainingSeconds).toBe(57);

    component.pauseExercise();
    expect(component.status).toBe('paused');
    jasmine.clock().tick(5000);
    expect(component.remainingSeconds).toBe(57);

    component.resumeExercise();
    expect(component.status).toBe('running');
    jasmine.clock().tick(2000);
    expect(component.remainingSeconds).toBe(55);

    component.resetExercise();
    expect(component.status).toBe('idle');
    expect(component.remainingSeconds).toBe(60);
  });

  it('should reach zero, mark as completed, and allow repeating the exercise', () => {
    component.startExercise();
    jasmine.clock().tick(60000);

    expect(component.remainingSeconds).toBe(0);
    expect(component.formattedTime).toBe('00:00');
    expect(component.status).toBe('completed');
    expect(component.activePromptTitle).toBe('¡Pausa completada!');

    component.repeatExercise();
    expect(component.status).toBe('running');
    expect(component.remainingSeconds).toBe(60);
  });

  it('should stop the timer when leaving the screen', () => {
    component.startExercise();
    jasmine.clock().tick(2000);
    expect(component.remainingSeconds).toBe(58);

    component.ionViewWillLeave();
    expect(component.status).toBe('paused');

    jasmine.clock().tick(5000);
    expect(component.remainingSeconds).toBe(58);
  });

  it('should evaluate base zone context using Haversine distance', () => {
    const geoService = TestBed.inject(GeolocationService);
    const baseZone = {
      label: 'Oficina',
      latitude: 19.432608,
      longitude: -99.133209,
      radiusMeters: 200,
      savedAt: Date.now(),
    };

    const nearContext = geoService.evaluateLocationContext(
      { latitude: 19.4327, longitude: -99.1333, accuracy: 12, timestamp: Date.now() },
      baseZone
    );
    expect(nearContext.zoneStatus).toBe('in-base');
    expect(nearContext.zoneLabel).toContain('Oficina');

    const farContext = geoService.evaluateLocationContext(
      { latitude: 19.442608, longitude: -99.133209, accuracy: 15, timestamp: Date.now() },
      baseZone
    );
    expect(farContext.zoneStatus).toBe('outside-base');
    expect(farContext.distanceMeters).toBeGreaterThan(200);
  });

  it('should block heavy multimedia capture when ContextRulesService disables cloudEvidenceEnabled (R3/R4)', () => {
    component.setContextZoneSimulation('outside-base');
    expect(component.contextRules.behavior().ruleId).toBe('R3');
    expect(component.contextRules.behavior().cloudEvidenceEnabled).toBeFalse();

    void component.capturePhoto();
    expect(component.capturedMediaUrl).toBeNull();
    expect(component.mediaError).toContain('R3');
  });
});
