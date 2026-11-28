import {
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { DatePipe, DecimalPipe, LowerCasePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { ViewWillLeave } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  bodyOutline,
  cameraOutline,
  checkmarkCircleOutline,
  compassOutline,
  eyeOutline,
  flagOutline,
  leafOutline,
  locationOutline,
  mapOutline,
  pauseOutline,
  playOutline,
  refreshOutline,
  sparklesOutline,
  timeOutline,
  trashOutline,
  videocamOutline,
  volumeHighOutline,
  volumeMuteOutline,
} from 'ionicons/icons';
import {
  ActiveBreakRecord,
  BaseZone,
  GeoErrorInfo,
  GeoPermissionState,
  GeolocationService,
  PauseLocationContext,
} from '../services/geolocation.service';
import {
  ActivityLevel,
  ContextRulesService,
  ContextZoneStatus,
} from '../services/context-rules.service';
import { NetworkService } from '../services/network.service';

export type ExerciseId = 'breathing' | 'stretching' | 'visual';
export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';
export type BreathPhase = 'ready' | 'inhale' | 'hold' | 'exhale';

export interface ExerciseStep {
  title: string;
  instruction: string;
  durationSeconds: number;
  phase?: BreathPhase;
}

export interface ActiveBreakExercise {
  id: ExerciseId;
  title: string;
  eyebrow: string;
  description: string;
  benefit: string;
  icon: string;
  defaultDuration: number;
  steps: ExerciseStep[];
}

@Component({
  selector: 'app-pausas-activas',
  templateUrl: './pausas-activas.page.html',
  styleUrls: ['./pausas-activas.page.scss'],
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    LowerCasePipe,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonIcon,
  ],
})
export class PausasActivasPage implements OnInit, OnDestroy, ViewWillLeave {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly geolocationService = inject(GeolocationService);
  public readonly contextRules = inject(ContextRulesService);
  public readonly networkService = inject(NetworkService);

  public readonly exercises: ActiveBreakExercise[] = [
    {
      id: 'breathing',
      title: 'Respiración guiada',
      eyebrow: 'OXIGENACIÓN Y CALMA',
      description: 'Sigue el ritmo del círculo interactivo para regular tu respiración y disminuir la tensión mental.',
      benefit: 'Reduce el estrés agudo y recupera la claridad mental en 1 minuto.',
      icon: 'leaf-outline',
      defaultDuration: 60,
      steps: [
        {
          title: 'Inhala',
          instruction: 'Toma aire suavemente por la nariz mientras el círculo se expande.',
          durationSeconds: 4,
          phase: 'inhale',
        },
        {
          title: 'Mantén',
          instruction: 'Conserva el aire un instante con los hombros relajados.',
          durationSeconds: 2,
          phase: 'hold',
        },
        {
          title: 'Exhala',
          instruction: 'Suelta el aire despacio por la boca mientras el círculo se contrae.',
          durationSeconds: 4,
          phase: 'exhale',
        },
      ],
    },
    {
      id: 'stretching',
      title: 'Estiramientos',
      eyebrow: 'MOVILIDAD SUAVE',
      description: 'Movimientos guiados de bajo impacto para liberar la rigidez acumulada en cuello, hombros y brazos.',
      benefit: 'Alivia la tensión postural tras permanecer frente a la pantalla.',
      icon: 'body-outline',
      defaultDuration: 60,
      steps: [
        {
          title: 'Inclinación de cuello',
          instruction: 'Inclina la cabeza suavemente de un lado al otro, acercando la oreja al hombro sin forzar.',
          durationSeconds: 20,
        },
        {
          title: 'Rotación de hombros',
          instruction: 'Realiza círculos lentos y amplios con los hombros hacia atrás mientras respiras profundo.',
          durationSeconds: 20,
        },
        {
          title: 'Apertura de brazos y muñecas',
          instruction: 'Extiende los brazos al frente, abre el pecho suavemente y gira las muñecas en ambos sentidos.',
          durationSeconds: 20,
        },
      ],
    },
    {
      id: 'visual',
      title: 'Descanso visual',
      eyebrow: 'SALUD OCULAR · 20-20-20',
      description: 'Aparta la vista de la pantalla y realiza pequeños ejercicios para relajar el enfoque de tus ojos.',
      benefit: 'Previene la fatiga visual digital, la sequedad ocular y el dolor de cabeza.',
      icon: 'eye-outline',
      defaultDuration: 60,
      steps: [
        {
          title: 'Enfoque lejano (6 metros)',
          instruction: 'Aparta la mirada de la pantalla y observa un punto lejano durante estos segundos.',
          durationSeconds: 20,
        },
        {
          title: 'Parpadeo consciente',
          instruction: 'Parpadea suavemente varias veces para lubricar y refrescar tus ojos de forma natural.',
          durationSeconds: 20,
        },
        {
          title: 'Relajación con ojos cerrados',
          instruction: 'Cierra los ojos sin apretar, suelta el entrecejo y descansa de la luz de la pantalla.',
          durationSeconds: 20,
        },
      ],
    },
  ];

  public selectedExercise: ActiveBreakExercise = this.exercises[0];
  public status: TimerStatus = 'idle';
  public totalSeconds = this.exercises[0].defaultDuration;
  public remainingSeconds = this.exercises[0].defaultDuration;
  public prefersReducedMotion = false;
  public soundEnabled = true;

  public readonly ringRadius = 104;
  public readonly ringCircumference = 2 * Math.PI * this.ringRadius;

  public geoPermission: GeoPermissionState = 'prompt';
  public geoLoading = false;
  public geoError: GeoErrorInfo | null = null;
  public locationContext: PauseLocationContext | null = null;
  public baseZone: BaseZone | null = null;
  public baseZoneInput = 'Mi espacio habitual';
  public breakHistory: ActiveBreakRecord[] = [];
  public capturedMediaUrl: string | null = null;
  public capturedMediaType: 'photo' | 'video' | null = null;
  public mediaError: string | null = null;

  private timerId: ReturnType<typeof setInterval> | null = null;
  private audioContext: AudioContext | null = null;
  private lastStepIndex = 0;
  private mediaQuery: MediaQueryList | null = null;
  private readonly mediaQueryListener = (event: MediaQueryListEvent): void => {
    this.prefersReducedMotion = event.matches;
    this.changeDetector.markForCheck();
  };

  constructor() {
    addIcons({
      alertCircleOutline,
      bodyOutline,
      cameraOutline,
      checkmarkCircleOutline,
      compassOutline,
      eyeOutline,
      flagOutline,
      leafOutline,
      locationOutline,
      mapOutline,
      pauseOutline,
      playOutline,
      refreshOutline,
      sparklesOutline,
      timeOutline,
      trashOutline,
      videocamOutline,
      volumeHighOutline,
      volumeMuteOutline,
    });
  }

  public ngOnInit(): void {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.prefersReducedMotion = this.mediaQuery.matches;
      this.mediaQuery.addEventListener?.('change', this.mediaQueryListener);
    }
    void this.initializeLocationContext();
  }

  public ionViewWillLeave(): void {
    this.stopAndResetOnLeave();
  }

  public ngOnDestroy(): void {
    this.clearTimer();
    this.clearCapturedMedia();
    if (this.audioContext && this.audioContext.state !== 'closed') {
      void this.audioContext.close().catch(() => undefined);
    }
    this.audioContext = null;
    this.mediaQuery?.removeEventListener?.('change', this.mediaQueryListener);
  }

  public selectExercise(exercise: ActiveBreakExercise): void {
    if (this.selectedExercise.id === exercise.id && this.status === 'idle') {
      return;
    }
    this.clearTimer();
    this.selectedExercise = exercise;
    this.totalSeconds = exercise.defaultDuration;
    this.remainingSeconds = exercise.defaultDuration;
    this.status = 'idle';
    this.changeDetector.markForCheck();
  }

  public startExercise(): void {
    if (this.status === 'running') {
      return;
    }
    if (this.status === 'completed' || this.remainingSeconds <= 0) {
      this.remainingSeconds = this.totalSeconds;
    }
    this.status = 'running';
    this.lastStepIndex = this.currentStepIndex;
    this.playCue('start');
    this.startInterval();
    this.changeDetector.markForCheck();
  }

  public toggleSound(): void {
    this.soundEnabled = !this.soundEnabled;
    if (this.soundEnabled) {
      this.playCue('phase');
    }
    this.changeDetector.markForCheck();
  }

  public pauseExercise(): void {
    if (this.status !== 'running') {
      return;
    }
    this.clearTimer();
    this.status = 'paused';
    this.changeDetector.markForCheck();
  }

  public resumeExercise(): void {
    if (this.status !== 'paused') {
      return;
    }
    this.status = 'running';
    this.startInterval();
    this.changeDetector.markForCheck();
  }

  public resetExercise(): void {
    this.clearTimer();
    this.remainingSeconds = this.totalSeconds;
    this.status = 'idle';
    this.changeDetector.markForCheck();
  }

  public repeatExercise(): void {
    this.clearTimer();
    this.remainingSeconds = this.totalSeconds;
    this.status = 'running';
    this.startInterval();
    this.changeDetector.markForCheck();
  }

  public get formattedTime(): string {
    const safeSeconds = Math.max(0, this.remainingSeconds);
    const minutes = Math.floor(safeSeconds / 60);
    const seconds = safeSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  public get elapsedSeconds(): number {
    return Math.max(0, this.totalSeconds - this.remainingSeconds);
  }

  public get progressOffset(): number {
    if (this.totalSeconds <= 0) {
      return 0;
    }
    const progress = this.elapsedSeconds / this.totalSeconds;
    return this.ringCircumference * (1 - Math.min(1, Math.max(0, progress)));
  }

  public get currentStepIndex(): number {
    const steps = this.selectedExercise.steps;
    if (!steps.length) {
      return 0;
    }

    if (this.status === 'idle' || this.status === 'completed') {
      return 0;
    }

    const cycleDuration = steps.reduce((sum, step) => sum + step.durationSeconds, 0);
    if (cycleDuration <= 0) {
      return 0;
    }

    const elapsedInCycle = this.elapsedSeconds % cycleDuration;
    let accumulated = 0;
    for (let index = 0; index < steps.length; index++) {
      accumulated += steps[index].durationSeconds;
      if (elapsedInCycle < accumulated) {
        return index;
      }
    }
    return 0;
  }

  public get currentStep(): ExerciseStep {
    return this.selectedExercise.steps[this.currentStepIndex] ?? this.selectedExercise.steps[0];
  }

  public get currentPhaseSecondsLeft(): number {
    const steps = this.selectedExercise.steps;
    if (!steps.length || this.status === 'idle' || this.status === 'completed') {
      return steps[0]?.durationSeconds ?? 0;
    }

    const cycleDuration = steps.reduce((sum, step) => sum + step.durationSeconds, 0);
    const elapsedInCycle = this.elapsedSeconds % cycleDuration;
    let accumulated = 0;
    for (const step of steps) {
      accumulated += step.durationSeconds;
      if (elapsedInCycle < accumulated) {
        return accumulated - elapsedInCycle;
      }
    }
    return steps[0].durationSeconds;
  }

  public get breathPhase(): BreathPhase {
    if (this.selectedExercise.id !== 'breathing') {
      return 'ready';
    }
    if (this.status === 'idle' || this.status === 'completed') {
      return 'ready';
    }
    return this.currentStep.phase ?? 'inhale';
  }

  public get activePromptTitle(): string {
    if (this.status === 'completed') {
      return '¡Pausa completada!';
    }
    if (this.status === 'idle') {
      return this.selectedExercise.id === 'breathing' ? 'Listo para respirar' : 'Listo para comenzar';
    }
    return this.currentStep.title;
  }

  public get activePromptInstruction(): string {
    if (this.status === 'completed') {
      return 'Excelente trabajo. Tomarte unos instantes para cuidar tu cuerpo y tu mente mejora tu bienestar diario.';
    }
    if (this.status === 'idle') {
      return 'Presiona Iniciar cuando estés en una posición cómoda para comenzar la guía interactiva.';
    }
    return this.currentStep.instruction;
  }

  public get statusBadgeText(): string {
    switch (this.status) {
      case 'running':
        return 'En curso';
      case 'paused':
        return 'En pausa';
      case 'completed':
        return 'Completado';
      default:
        return 'Listo';
    }
  }

  private startInterval(): void {
    this.clearTimer();
    this.timerId = setInterval(() => {
      if (this.remainingSeconds > 1) {
        this.remainingSeconds -= 1;
        const stepIdx = this.currentStepIndex;
        if (stepIdx !== this.lastStepIndex) {
          this.lastStepIndex = stepIdx;
          this.playCue('phase');
        }
      } else {
        this.remainingSeconds = 0;
        this.status = 'completed';
        this.playCue('complete');
        this.clearTimer();
        void this.recordCompletedBreak();
      }
      this.changeDetector.markForCheck();
    }, 1000);
  }

  private playCue(type: 'start' | 'phase' | 'complete'): void {
    if (!this.soundEnabled || typeof window === 'undefined') {
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioContext) {
        this.audioContext = new AudioCtx();
      }
      if (this.audioContext.state === 'suspended') {
        void this.audioContext.resume().catch(() => undefined);
      }
      const now = this.audioContext.currentTime;
      const osc = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      osc.type = 'sine';
      const freq = type === 'start' ? 528 : type === 'complete' ? 660 : 432;
      osc.frequency.setValueAtTime(freq, now);
      if (type === 'complete') {
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.35);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (type === 'complete' ? 0.55 : 0.28));
      osc.connect(gain);
      gain.connect(this.audioContext.destination);
      osc.start(now);
      osc.stop(now + (type === 'complete' ? 0.56 : 0.3));
    } catch {
      // Ignorar si el navegador bloquea la reproducción de audio sin interacción
    }
  }

  private stopAndResetOnLeave(): void {
    if (this.timerId !== null || this.status === 'running') {
      this.clearTimer();
      this.status = 'paused';
      this.changeDetector.markForCheck();
    }
  }

  public async requestAndFetchLocation(): Promise<void> {
    this.geoLoading = true;
    this.geoError = null;
    this.changeDetector.markForCheck();

    try {
      const result = await this.geolocationService.getCurrentCoordinates();
      this.geoPermission = await this.geolocationService.checkPermission();
      if (result.coords) {
        this.locationContext = this.geolocationService.evaluateLocationContext(
          result.coords,
          this.baseZone
        );
        this.contextRules.setZoneStatus(this.locationContext.zoneStatus);
      } else if (result.error) {
        this.geoError = result.error;
      }
    } finally {
      this.geoLoading = false;
      this.changeDetector.markForCheck();
    }
  }

  public async saveCurrentAsBaseZone(): Promise<void> {
    if (!this.locationContext) {
      return;
    }
    const label = this.baseZoneInput.trim() || 'Mi espacio habitual';
    const zone: BaseZone = {
      label,
      latitude: this.locationContext.coords.latitude,
      longitude: this.locationContext.coords.longitude,
      radiusMeters: 200,
      savedAt: Date.now(),
    };
    await this.geolocationService.saveBaseZone(zone);
    this.baseZone = zone;
    this.locationContext = this.geolocationService.evaluateLocationContext(
      this.locationContext.coords,
      this.baseZone
    );
    this.contextRules.setZoneStatus(this.locationContext.zoneStatus);
    this.changeDetector.markForCheck();
  }

  public async clearBaseZone(): Promise<void> {
    await this.geolocationService.clearBaseZone();
    this.baseZone = null;
    if (this.locationContext) {
      this.locationContext = this.geolocationService.evaluateLocationContext(
        this.locationContext.coords,
        null
      );
      this.contextRules.setZoneStatus(this.locationContext.zoneStatus);
    } else {
      this.contextRules.setZoneStatus('no-base');
    }
    this.changeDetector.markForCheck();
  }

  public applyRecommendedExercise(): void {
    const recommendedId = this.contextRules.behavior().recommendedExercise;
    const match = this.exercises.find((e) => e.id === recommendedId);
    if (match) {
      this.selectExercise(match);
    }
  }

  public setContextZoneSimulation(zone: ContextZoneStatus | null): void {
    this.contextRules.setSimulatedZone(zone);
  }

  public setContextActivity(level: ActivityLevel): void {
    this.contextRules.setActivityLevel(level);
  }

  public async capturePhoto(): Promise<void> {
    this.mediaError = null;
    if (!this.contextRules.behavior().cloudEvidenceEnabled) {
      this.mediaError = `Evidencia multimedia deshabilitada por la regla activa (${this.contextRules.behavior().ruleId}: ahorro de datos o modo sin nube).`;
      this.changeDetector.markForCheck();
      return;
    }
    try {
      const photo = await Camera.getPhoto({
        quality: 75,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
      });
      if (photo.dataUrl) {
        this.capturedMediaUrl = photo.dataUrl;
        this.capturedMediaType = 'photo';
      }
    } catch (err) {
      const message = (err as { message?: string } | null)?.message ?? '';
      if (!message.toLowerCase().includes('cancel')) {
        this.mediaError = 'No se pudo acceder a la cámara. Verifica los permisos del dispositivo.';
      }
    }
    this.changeDetector.markForCheck();
  }

  public onVideoSelected(event: Event): void {
    this.mediaError = null;
    const input = event.target as HTMLInputElement | null;
    if (!this.contextRules.behavior().cloudEvidenceEnabled) {
      if (input) {
        input.value = '';
      }
      this.mediaError = `Carga de video bloqueada por la regla activa (${this.contextRules.behavior().ruleId}: ahorro de datos o modo sin nube).`;
      this.changeDetector.markForCheck();
      return;
    }
    const file = input?.files?.[0];
    if (!file) {
      return;
    }
    if (!file.type.startsWith('video/')) {
      this.mediaError = 'El archivo seleccionado no es un video válido.';
      this.changeDetector.markForCheck();
      return;
    }
    if (this.capturedMediaUrl && this.capturedMediaUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.capturedMediaUrl);
    }
    this.capturedMediaUrl = URL.createObjectURL(file);
    this.capturedMediaType = 'video';
    if (input) {
      input.value = '';
    }
    this.changeDetector.markForCheck();
  }

  public clearCapturedMedia(): void {
    if (this.capturedMediaUrl && this.capturedMediaUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.capturedMediaUrl);
    }
    this.capturedMediaUrl = null;
    this.capturedMediaType = null;
    this.mediaError = null;
    this.changeDetector.markForCheck();
  }

  public formatDistance(meters: number | null): string {
    return this.geolocationService.formatDistance(meters);
  }

  public get mapsUrl(): string | null {
    if (!this.locationContext) {
      return null;
    }
    return this.geolocationService.buildMapsUrl(
      this.locationContext.coords.latitude,
      this.locationContext.coords.longitude
    );
  }

  private async initializeLocationContext(): Promise<void> {
    try {
      this.baseZone = await this.geolocationService.getBaseZone();
      if (this.baseZone) {
        this.baseZoneInput = this.baseZone.label;
      }
      this.breakHistory = await this.geolocationService.getBreakHistory();
      this.geoPermission = await this.geolocationService.checkPermission();
      if (this.geoPermission === 'granted') {
        await this.requestAndFetchLocation();
      }
    } catch {
      // No bloquear la pantalla de pausas activas si Preferences o Permissions fallan en entorno web/test
    }
    this.changeDetector.markForCheck();
  }

  private async recordCompletedBreak(): Promise<void> {
    const behavior = this.contextRules.behavior();
    const allowEvidence = behavior.cloudEvidenceEnabled;
    const record: ActiveBreakRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      exerciseId: this.selectedExercise.id,
      exerciseTitle: this.selectedExercise.title,
      durationSeconds: this.totalSeconds,
      completedAt: Date.now(),
      location: this.locationContext,
      mediaDataUrl: allowEvidence && this.capturedMediaType === 'photo' ? this.capturedMediaUrl : null,
      mediaType: allowEvidence ? this.capturedMediaType : null,
      appliedRuleId: behavior.ruleId,
      syncMode: behavior.mode,
    };
    try {
      this.breakHistory = await this.geolocationService.saveBreakRecord(record);
    } catch {
      this.breakHistory = [record, ...this.breakHistory].slice(0, 20);
    }
    this.changeDetector.markForCheck();
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
