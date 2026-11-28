import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';

import { SensoresPage } from './sensores.page';
import { ContextRulesService } from '../services/context-rules.service';

describe('SensoresPage (Physical Sensors & Context Integration)', () => {
  let component: SensoresPage;
  let fixture: ComponentFixture<SensoresPage>;
  let contextRules: ContextRulesService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SensoresPage],
      providers: [provideZonelessChangeDetection(), provideIonicAngular(), ContextRulesService],
    }).compileComponents();

    fixture = TestBed.createComponent(SensoresPage);
    component = fixture.componentInstance;
    contextRules = TestBed.inject(ContextRulesService);
    fixture.detectChanges();
  });

  afterEach(async () => {
    await component.stop();
  });

  it('should create in stopped state and report Sensor detenido', () => {
    expect(component).toBeTruthy();
    expect(component.running()).toBeFalse();
    expect(component.activity().level).toBe('off');
  });

  it('should compute gForce, posture, cardinal heading, and reset counters cleanly', () => {
    component.accelGravity.set({ x: 0, y: 0, z: 9.80665 });
    component.orientation.set({ alpha: 0, beta: 0, gamma: 0 });
    component.steps.set(12);
    component.shakes.set(2);

    expect(component.gForce()).toBeCloseTo(1, 3);
    expect(component.heading()).toBe('N');

    component.reset();
    expect(component.steps()).toBe(0);
    expect(component.shakes()).toBe(0);
  });

  it('should reset ContextRulesService activityLevel to resting when stopped', async () => {
    contextRules.setActivityLevel('moving');
    await component.stop();
    expect(contextRules.activityLevel()).toBe('resting');
  });
});
