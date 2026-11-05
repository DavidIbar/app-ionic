import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonIcon,
  IonNote,
  IonSpinner,
  IonRefresher,
  IonRefresherContent,
  ViewWillEnter,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { refreshOutline, schoolOutline, cloudOfflineOutline, heartOutline } from 'ionicons/icons';
import { AuthService } from '../services/auth.service';
import { Checkin, WellnessService } from '../services/wellness.service';
import { NetworkStatusComponent } from '../components/network-status/network-status.component';

@Component({
  selector: 'app-tab2',
  templateUrl: 'tab2.page.html',
  styleUrls: ['tab2.page.scss'],
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonIcon,
    IonNote,
    IonSpinner,
    IonRefresher,
    IonRefresherContent,
    NetworkStatusComponent,
  ],
})
export class Tab2Page implements OnInit, ViewWillEnter {
  public readonly authService = inject(AuthService);
  private readonly wellnessService = inject(WellnessService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  public records: Checkin[] = [];
  public isLoading = true;
  public errorMessage = '';
  public isOffline = false;

  constructor() {
    addIcons({ refreshOutline, schoolOutline, cloudOfflineOutline, heartOutline });
  }

  async ngOnInit(): Promise<void> {
    this.wellnessService.networkService.onReconnect(async () => {
      await this.loadRecords();
    });
    await this.loadRecords();
  }

  async ionViewWillEnter(): Promise<void> {
    await this.loadRecords();
  }

  async refresh(event?: CustomEvent): Promise<void> {
    await this.loadRecords();
    event?.detail.complete();
  }

  public formatDate(value?: string): string {
    if (!value) return 'Fecha no disponible';
    return new Date(value).toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  public formatRelativeDate(value?: string): string {
    if (!value) return 'Fecha no disponible';
    const date = new Date(value);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return 'Hoy';
    if (date.toDateString() === yesterday.toDateString()) return 'Ayer';
    return this.formatDate(value);
  }

  public get activityCount(): number {
    return this.records.reduce((count, record) => count + (record.study_performance === null ? 1 : 2), 0);
  }

  public wellnessSummary(record: Checkin): string {
    const energy = record.energy === 'high' ? 'energía alta' : record.energy === 'low' ? 'energía baja' : 'energía media';
    return `${energy} · ánimo ${record.mood}/5 · estrés ${record.stress_level}/5`;
  }

  private async loadRecords(): Promise<void> {
    const user = this.authService.currentUser() ?? await this.authService.restoreSession();
    if (!user) {
      this.records = [];
      this.errorMessage = 'Inicia sesión para consultar tus registros.';
      this.isLoading = false;
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    try {
      this.records = await this.wellnessService.getHistory(user.id);
      this.isOffline = this.wellnessService.isUsingCachedHistory() || !this.wellnessService.isOnline();
    } catch (error) {
      this.records = [];
      this.isOffline = !this.wellnessService.isOnline();
      this.errorMessage = error instanceof Error ? error.message : 'No se pudieron cargar los registros.';
    } finally {
      this.isLoading = false;
      this.changeDetector.markForCheck();
    }
  }
}
