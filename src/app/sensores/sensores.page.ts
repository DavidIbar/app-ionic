import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { Motion, AccelListenerEvent, RotationRate } from '@capacitor/motion';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { ContextRulesService } from '../services/context-rules.service';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  ViewWillLeave,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  compassOutline,
  footstepsOutline,
  phonePortraitOutline,
  playOutline,
  pulseOutline,
  refreshOutline,
  speedometerOutline,
  stopOutline,
  syncOutline,
  informationCircleOutline,
} from 'ionicons/icons';

interface Vector3 {
  x: number;
  y: number;
  z: number;
}

interface DeviceMotionEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/**
 * Página de sensores: lee el acelerómetro, el giroscopio y la orientación
 * del dispositivo usando el plugin oficial @capacitor/motion
 * (que internamente usa los eventos web DeviceMotionEvent y DeviceOrientationEvent).
 */
@Component({
  selector: 'app-sensores',
  templateUrl: './sensores.page.html',
  styleUrls: ['./sensores.page.scss'],
  imports: [DecimalPipe, IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonIcon],
})
export class SensoresPage implements OnDestroy, ViewWillLeave {
  /** Gravedad estándar (m/s²). */
  private static readonly G = 9.80665;
  /** Umbral (m/s² de aceleración lineal) a partir del cual consideramos un "paso"/movimiento. */
  private static readonly STEP_THRESHOLD = 2.2;
  /** Umbral para detectar una sacudida fuerte. */
  private static readonly SHAKE_THRESHOLD = 15;
  /** Frecuencia de refresco de la UI (ms) para no redibujar en cada evento (~60 Hz). */
  private static readonly UI_INTERVAL = 100;
  private static readonly HISTORY_SIZE = 60;

  readonly platform = Capacitor.getPlatform();
  readonly isNative = Capacitor.isNativePlatform();

  // ----- Estado mostrado en pantalla -----
  readonly running = signal(false);
  readonly error = signal<string | null>(null);
  readonly accelGravity = signal<Vector3>({ x: 0, y: 0, z: 0 });
  readonly accelLinear = signal<Vector3>({ x: 0, y: 0, z: 0 });
  readonly rotationRate = signal<RotationRate>({ alpha: 0, beta: 0, gamma: 0 });
  readonly orientation = signal<RotationRate>({ alpha: 0, beta: 0, gamma: 0 });
  readonly intervalMs = signal(0);
  readonly eventCount = signal(0);
  readonly steps = signal(0);
  readonly shakes = signal(0);
  readonly history = signal<number[]>([]);
  readonly lastEventAt = signal<Date | null>(null);

  /** Magnitud del vector de aceleración con gravedad: ≈ 9.8 en reposo. */
  readonly magnitude = computed(() => this.norm(this.accelGravity()));
  /** Magnitud de la aceleración lineal (sin gravedad): ≈ 0 en reposo. */
  readonly linearMagnitude = computed(() => this.norm(this.accelLinear()));
  /** Fuerza G que experimenta el teléfono. */
  readonly gForce = computed(() => this.magnitude() / SensoresPage.G);

  /** Estado de actividad interpretado a partir de la aceleración lineal. */
  readonly activity = computed(() => {
    const m = this.linearMagnitude();
    if (!this.running()) return { label: 'Sensor detenido', level: 'off' };
    if (m < 0.6) return { label: 'En reposo', level: 'rest' };
    if (m < 3) return { label: 'Movimiento suave', level: 'soft' };
    if (m < 8) return { label: 'Movimiento activo', level: 'active' };
    return { label: 'Movimiento intenso', level: 'intense' };
  });

  /** Posición física del teléfono deducida de la gravedad. */
  readonly posture = computed(() => {
    const { x, y, z } = this.accelGravity();
    if (!this.running()) return '—';
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    if (az > ay && az > ax) return z > 0 ? 'Acostado boca arriba (pantalla al cielo)' : 'Acostado boca abajo';
    if (ay > ax) return y > 0 ? 'Vertical (retrato)' : 'Vertical invertido';
    return x > 0 ? 'Horizontal (paisaje izquierda)' : 'Horizontal (paisaje derecha)';
  });

  /** Punto cardinal aproximado a partir de alpha (0-360). */
  readonly heading = computed(() => {
    const a = this.orientation().alpha ?? 0;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    return dirs[Math.round((((360 - a) % 360) / 45)) % 8];
  });

  /** Posición de la "burbuja" del nivel según beta/gamma (limitado a ±45°). */
  readonly bubble = computed(() => {
    const clamp = (v: number) => Math.max(-45, Math.min(45, v));
    const { beta, gamma } = this.orientation();
    return { x: (clamp(gamma ?? 0) / 45) * 50, y: (clamp(beta ?? 0) / 45) * 50 };
  });

  /** Puntos SVG para la gráfica de magnitud en tiempo real. */
  readonly chartPoints = computed(() => {
    const data = this.history();
    const max = 25;
    return data
      .map((v, i) => `${(i / (SensoresPage.HISTORY_SIZE - 1)) * 300},${100 - (Math.min(v, max) / max) * 100}`)
      .join(' ');
  });

  // ----- Internos -----
  private readonly contextRules = inject(ContextRulesService);
  private handles: PluginListenerHandle[] = [];
  private isStarting = false;
  private noEventsTimer: ReturnType<typeof setTimeout> | null = null;
  private lastUiUpdate = 0;
  private aboveStepThreshold = false;
  private lastStepAt = 0;
  private lastShakeAt = 0;
  private pendingAccel: AccelListenerEvent | null = null;
  private pendingOrientation: RotationRate | null = null;

  constructor() {
    addIcons({
      compassOutline, footstepsOutline, phonePortraitOutline, playOutline, pulseOutline,
      refreshOutline, speedometerOutline, stopOutline, syncOutline, informationCircleOutline,
    });
  }

  async start(): Promise<void> {
    if (this.running() || this.isStarting) {
      return;
    }
    this.isStarting = true;
    this.error.set(null);
    try {
      // iOS 13+ exige pedir permiso explícito, y debe hacerse tras un gesto del usuario (este botón).
      const dme = (window as Window & { DeviceMotionEvent?: DeviceMotionEventWithPermission }).DeviceMotionEvent;
      if (dme && typeof dme.requestPermission === 'function') {
        const state = await dme.requestPermission();
        if (state !== 'granted') {
          this.error.set('Permiso de sensores de movimiento denegado.');
          return;
        }
      }
      if (!('DeviceMotionEvent' in window)) {
        this.error.set('Este dispositivo/navegador no expone sensores de movimiento.');
        return;
      }

      this.handles.push(await Motion.addListener('accel', (e) => this.onAccel(e)));
      this.handles.push(await Motion.addListener('orientation', (e) => this.onOrientation(e)));
      this.running.set(true);

      // Si a los 2 s no llegó ningún evento, el hardware no está disponible (p. ej. PC de escritorio).
      if (this.noEventsTimer !== null) {
        clearTimeout(this.noEventsTimer);
      }
      this.noEventsTimer = setTimeout(() => {
        if (this.running() && this.eventCount() === 0) {
          this.error.set('No se reciben eventos. Prueba en un teléfono real (en PC no hay acelerómetro) o usa DevTools > Sensors.');
        }
      }, 2000);
    } catch (err) {
      this.error.set('No se pudo iniciar el sensor: ' + (err as Error).message);
    } finally {
      this.isStarting = false;
    }
  }

  async stop(): Promise<void> {
    if (this.noEventsTimer !== null) {
      clearTimeout(this.noEventsTimer);
      this.noEventsTimer = null;
    }
    await Promise.all(this.handles.map((h) => h.remove()));
    this.handles = [];
    this.running.set(false);
    this.contextRules.setActivityLevel('resting');
  }

  reset(): void {
    this.steps.set(0);
    this.shakes.set(0);
    this.eventCount.set(0);
    this.history.set([]);
  }

  ionViewWillLeave(): void {
    void this.stop();
  }

  ngOnDestroy(): void {
    void this.stop();
  }

  /** Evento 'accel' (DeviceMotionEvent): llega ~60 veces por segundo. */
  private onAccel(e: AccelListenerEvent): void {
    this.eventCount.update((n) => n + 1);
    this.pendingAccel = e;
    this.detectStepsAndShake(e);
    this.flushUi();
  }

  /** Evento 'orientation' (DeviceOrientationEvent). */
  private onOrientation(e: RotationRate): void {
    this.pendingOrientation = e;
    this.flushUi();
  }

  /** Detección simple de pasos (cruce de umbral con histéresis) y de sacudidas. */
  private detectStepsAndShake(e: AccelListenerEvent): void {
    const now = Date.now();
    const lin = this.norm(e.acceleration);

    if (!this.aboveStepThreshold && lin > SensoresPage.STEP_THRESHOLD && now - this.lastStepAt > 300) {
      this.aboveStepThreshold = true;
      this.lastStepAt = now;
      this.steps.update((s) => s + 1);
    } else if (this.aboveStepThreshold && lin < SensoresPage.STEP_THRESHOLD * 0.5) {
      this.aboveStepThreshold = false;
    }

    if (lin > SensoresPage.SHAKE_THRESHOLD && now - this.lastShakeAt > 1000) {
      this.lastShakeAt = now;
      this.shakes.update((s) => s + 1);
      // Retroalimentación física: vibración al detectar sacudida.
      Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => navigator.vibrate?.(200));
    }
  }

  /** Actualiza las señales de la UI como máximo cada UI_INTERVAL ms. */
  private flushUi(): void {
    const now = performance.now();
    if (now - this.lastUiUpdate < SensoresPage.UI_INTERVAL) return;
    this.lastUiUpdate = now;

    if (this.pendingAccel) {
      const e = this.pendingAccel;
      const linearVec = this.safe(e.acceleration);
      this.accelGravity.set(this.safe(e.accelerationIncludingGravity));
      this.accelLinear.set(linearVec);
      this.contextRules.setActivityLevel(this.norm(linearVec) >= 0.6 ? 'moving' : 'resting');
      this.rotationRate.set({
        alpha: e.rotationRate?.alpha ?? 0,
        beta: e.rotationRate?.beta ?? 0,
        gamma: e.rotationRate?.gamma ?? 0,
      });
      this.intervalMs.set(e.interval ?? 0);
      this.lastEventAt.set(new Date());
      this.history.update((h) => [...h, this.norm(e.accelerationIncludingGravity)].slice(-SensoresPage.HISTORY_SIZE));
      this.pendingAccel = null;
    }
    if (this.pendingOrientation) {
      const o = this.pendingOrientation;
      this.orientation.set({ alpha: o.alpha ?? 0, beta: o.beta ?? 0, gamma: o.gamma ?? 0 });
      this.pendingOrientation = null;
    }
  }

  private safe(v: Partial<Vector3> | null | undefined): Vector3 {
    return { x: v?.x ?? 0, y: v?.y ?? 0, z: v?.z ?? 0 };
  }

  private norm(v: Partial<Vector3> | null | undefined): number {
    const { x, y, z } = this.safe(v);
    return Math.sqrt(x * x + y * y + z * z);
  }
}
