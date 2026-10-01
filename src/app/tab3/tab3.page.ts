import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, inject } from '@angular/core';
import { IonButtons, IonButton, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { informationCircleOutline } from 'ionicons/icons';
import Highcharts from 'highcharts';
import { AuthService } from '../services/auth.service';
import { Checkin, WellnessService } from '../services/wellness.service';

type Range = 7 | 14 | 30;

@Component({
  selector: 'app-tab3',
  templateUrl: 'tab3.page.html',
  styleUrls: ['tab3.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonButtons, IonIcon],
})
export class Tab3Page implements AfterViewInit, OnDestroy {
  @ViewChild('energyChart', { static: true }) private readonly energyChart!: ElementRef<HTMLDivElement>;
  @ViewChild('sleepChart', { static: true }) private readonly sleepChart!: ElementRef<HTMLDivElement>;
  @ViewChild('studyChart', { static: true }) private readonly studyChart!: ElementRef<HTMLDivElement>;
  @ViewChild('distributionChart', { static: true }) private readonly distributionChart!: ElementRef<HTMLDivElement>;

  public range: Range = 14;
  public history: Checkin[] = [];
  public isLoading = true;
  public isOffline = false;
  public wellbeingScore: number | null = null;

  private readonly authService = inject(AuthService);
  private readonly wellnessService = inject(WellnessService);
  private charts: Highcharts.Chart[] = [];

  constructor() { addIcons({ informationCircleOutline }); }

  async ngAfterViewInit(): Promise<void> {
    const user = this.authService.currentUser() ?? await this.authService.restoreSession();
    if (!user) { this.isLoading = false; return; }
    this.history = await this.wellnessService.getCachedHistory(user.id);
    this.renderCharts();
    try {
      this.history = await this.wellnessService.getHistory(user.id, this.dateFromRange());
      this.isOffline = this.wellnessService.isUsingCachedHistory();
      this.renderCharts();
    } catch {
      this.isOffline = this.history.length > 0;
    } finally {
      this.isLoading = false;
    }
  }

  ngOnDestroy(): void { this.destroyCharts(); }

  async setRange(range: Range): Promise<void> {
    this.range = range;
    const user = this.authService.currentUser();
    if (!user) return;
    try {
      this.history = await this.wellnessService.getHistory(user.id, this.dateFromRange());
      this.isOffline = this.wellnessService.isUsingCachedHistory();
      this.renderCharts();
    } catch { this.isOffline = true; }
  }

  private dateFromRange(): string {
    const date = new Date();
    date.setDate(date.getDate() - this.range + 1);
    return date.toISOString().slice(0, 10);
  }

  private renderCharts(): void {
    this.destroyCharts();
    const records = this.history.slice(-this.range);
    this.wellbeingScore = records.length ? Math.round(records.reduce((sum, item) => sum + this.score(item), 0) / records.length) : null;
    const categories = records.map((item) => this.label(item.created_at));
    const values = records.map((item) => this.energyValue(item.energy));
    this.charts.push(this.makeChart(this.energyChart.nativeElement, 'Energía diaria', categories, [{ type: 'line', name: 'Energía', data: values, color: '#e26d4f' }]));
    this.charts.push(this.makeChart(this.sleepChart.nativeElement, 'Sueño y energía', categories, [
      { type: 'line', name: 'Energía', data: values, color: '#e26d4f' },
      { type: 'line', name: 'Durmió bien', data: records.map((item) => item.slept_well ? 3 : 1), color: '#427a68' },
    ]));
    this.charts.push(this.makeChart(this.studyChart.nativeElement, 'Rendimiento de estudio', categories, [{ type: 'line', name: 'Rendimiento', data: records.map((item) => item.study_performance), color: '#d39b3f' }]));
    const counts = ['high', 'medium', 'low'].map((energy) => records.filter((item) => item.energy === energy).length);
    this.charts.push(Highcharts.chart(this.distributionChart.nativeElement, {
      chart: { type: 'column', height: 270, backgroundColor: 'transparent' }, credits: { enabled: false }, title: { text: 'Días por nivel de energía', align: 'left', style: { color: '#20322f', fontSize: '16px' } },
      xAxis: { categories: ['Alta', 'Media', 'Baja'] }, yAxis: { min: 0, title: { text: 'Días' } }, legend: { enabled: false },
      series: [{ type: 'column', name: 'Días', data: counts, colorByPoint: true, colors: ['#427a68', '#d39b3f', '#e26d4f'] }],
    }));
  }

  private makeChart(container: HTMLDivElement, title: string, categories: string[], series: Highcharts.SeriesOptionsType[]): Highcharts.Chart {
    return Highcharts.chart(container, {
      chart: { type: 'line', height: 270, backgroundColor: 'transparent' }, credits: { enabled: false }, title: { text: title, align: 'left', style: { color: '#20322f', fontSize: '16px' } },
      xAxis: { categories, tickmarkPlacement: 'on' }, yAxis: { min: 0, max: 5, tickInterval: 1, title: { text: undefined } }, tooltip: { shared: true }, legend: { enabled: true },
      plotOptions: { series: { connectNulls: false, marker: { radius: 4 } } }, series,
    });
  }

  private score(item: Checkin): number { return ((this.energyValue(item.energy) + (item.slept_well ? 5 : 1) + item.mood) / 15) * 100; }
  private energyValue(energy: Checkin['energy']): number { return energy === 'high' ? 5 : energy === 'medium' ? 3 : 1; }
  private label(value?: string): string { return value ? new Date(value).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : ''; }
  private destroyCharts(): void { this.charts.forEach((chart) => chart.destroy()); this.charts = []; }
}
