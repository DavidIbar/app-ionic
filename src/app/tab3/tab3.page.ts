import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, inject } from '@angular/core';
import { IonButtons, IonButton, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar, ViewWillEnter } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { informationCircleOutline } from 'ionicons/icons';
import * as d3 from 'd3';
import { AuthService } from '../services/auth.service';
import { Checkin, WellnessService } from '../services/wellness.service';
import { ApiStatusComponent } from '../components/api-status/api-status.component';
import { NetworkStatusComponent } from '../components/network-status/network-status.component';

type Range = 7 | 14 | 30;

@Component({
  selector: 'app-tab3',
  templateUrl: 'tab3.page.html',
  styleUrls: ['tab3.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonButtons, IonIcon, ApiStatusComponent, NetworkStatusComponent],
})
export class Tab3Page implements AfterViewInit, OnDestroy, ViewWillEnter {
  @ViewChild('wellbeingChart', { static: true }) private readonly wellbeingChart!: ElementRef<HTMLDivElement>;
  @ViewChild('wellbeingHistogram', { static: true }) private readonly wellbeingHistogram!: ElementRef<HTMLDivElement>;

  public range: Range = 14;
  public history: Checkin[] = [];
  public isLoading = true;
  public isOffline = false;
  public wellbeingScore: number | null = null;

  private readonly authService = inject(AuthService);
  private readonly wellnessService = inject(WellnessService);

  constructor() { addIcons({ informationCircleOutline }); }

  async ngAfterViewInit(): Promise<void> {
    this.wellnessService.networkService.onReconnect(async () => {
      await this.loadData();
    });
    await this.loadData();
  }

  async ionViewWillEnter(): Promise<void> {
    await this.loadData();
  }

  private async loadData(): Promise<void> {
    const user = this.authService.currentUser() ?? await this.authService.restoreSession();
    if (!user) { this.isLoading = false; return; }
    this.history = await this.wellnessService.getCachedHistory(user.id);
    this.renderCharts();
    try {
      this.history = await this.wellnessService.getHistory(user.id, this.dateFromRange());
      this.isOffline = this.wellnessService.isUsingCachedHistory() || !this.wellnessService.isOnline();
      this.renderCharts();
    } catch {
      this.isOffline = this.history.length > 0 || !this.wellnessService.isOnline();
    } finally {
      this.isLoading = false;
    }
  }

  ngOnDestroy(): void {
    d3.select(this.wellbeingChart.nativeElement).selectAll('*').remove();
    d3.select(this.wellbeingHistogram.nativeElement).selectAll('*').remove();
  }

  async setRange(range: Range): Promise<void> {
    this.range = range;
    const user = this.authService.currentUser();
    if (!user) return;
    try {
      this.history = await this.wellnessService.getHistory(user.id, this.dateFromRange());
      this.isOffline = this.wellnessService.isUsingCachedHistory() || !this.wellnessService.isOnline();
      this.renderCharts();
    } catch { this.isOffline = true; }
  }

  private dateFromRange(): string {
    const date = new Date();
    date.setDate(date.getDate() - this.range + 1);
    return date.toISOString().slice(0, 10);
  }

  private renderCharts(): void {
    const records = this.history.slice(-this.range);
    this.wellbeingScore = records.length ? Math.round(records.reduce((sum, item) => sum + this.score(item), 0) / records.length) : null;
    this.renderWellbeingDonut(this.wellbeingScore);
    this.renderHistogram(records.map((record) => this.score(record)), 'Distribución de tu bienestar', 'Puntaje de bienestar (%)');
  }

  private score(item: Checkin): number { return ((this.energyValue(item.energy) + (item.slept_well ? 5 : 1) + item.mood) / 15) * 100; }
  private energyValue(energy: Checkin['energy']): number { return energy === 'high' ? 5 : energy === 'medium' ? 3 : 1; }

  private renderWellbeingDonut(score: number | null): void {
    const container = this.wellbeingChart.nativeElement;
    d3.select(container).selectAll('*').remove();

    const width = Math.max(container.clientWidth, 280);
    const height = Math.min(500, width / 2);
    const outerRadius = height / 2 - 10;
    const innerRadius = outerRadius * 0.75;
    const tau = 2 * Math.PI;
    const value = (score ?? 0) / 100;

    const svg = d3.select(container)
      .append('svg')
      .attr('role', 'img')
      .attr('aria-label', `Puntaje de bienestar: ${score ?? 0}%`)
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', '100%')
      .attr('height', height);

    const group = svg.append('g').attr('transform', `translate(${width / 2},${height / 2})`);
    const arc = d3.arc<{ endAngle: number }>()
      .innerRadius(innerRadius)
      .outerRadius(outerRadius)
      .startAngle(0);
    group.append('path')
      .datum({ endAngle: tau })
      .attr('fill', '#ddd')
      .attr('d', arc);
    const foreground = group.append('path')
      .datum({ endAngle: 0 })
      .attr('fill', '#e26d4f')
      .attr('d', arc);

    foreground
      .transition()
      .duration(750)
      .attrTween('d', (datum) => {
        const interpolate = d3.interpolate(datum.endAngle, value * tau);
        return (t) => {
          datum.endAngle = interpolate(t);
          return arc(datum) ?? '';
        };
      });

    group.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '-0.1em')
      .attr('fill', '#20322f')
      .attr('font-size', Math.min(32, width / 10))
      .attr('font-weight', '700')
      .text(score === null ? '—' : `${score}%`);
    group.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '1.7em')
      .attr('fill', '#6d7e79')
      .attr('font-size', '12px')
      .text('bienestar del periodo');
  }

  private renderHistogram(values: number[], title: string, xLabel: string): void {
    const container = this.wellbeingHistogram.nativeElement;
    d3.select(container).selectAll('*').remove();

    const width = Math.max(container.clientWidth - 20, 280);
    const height = 300;
    const margin = { top: 48, right: 18, bottom: 52, left: 42 };
    const bins = d3.bin<number, number>()
      .domain([0, 100])
      .thresholds([0, 20, 40, 60, 80, 100])(values);
    const maxFrequency = Math.max(d3.max(bins, (bin) => bin.length) ?? 0, 1);
    const x = d3.scaleLinear().domain([0, 100]).range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain([0, maxFrequency]).nice().range([height - margin.bottom, margin.top]);
    const svg = d3.select(container)
      .append('svg')
      .attr('role', 'img')
      .attr('aria-label', `${title}. ${values.length} registros.`)
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', '100%')
      .attr('height', height);

    svg.append('text')
      .attr('x', margin.left)
      .attr('y', 22)
      .attr('fill', '#20322f')
      .attr('font-size', '16px')
      .attr('font-weight', '600')
      .text(title);
    svg.append('g')
      .attr('transform', `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).ticks(5).tickSizeOuter(0))
      .call((axis) => axis.select('.domain').attr('stroke', '#b9cbc2'))
      .call((axis) => axis.selectAll('.tick line').attr('stroke', '#b9cbc2'))
      .call((axis) => axis.append('text')
        .attr('x', width - margin.right)
        .attr('y', 42)
        .attr('fill', '#6d7e79')
        .attr('text-anchor', 'end')
        .text(xLabel));
    svg.append('g')
      .attr('transform', `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).ticks(Math.min(maxFrequency, 5)))
      .call((axis) => axis.select('.domain').remove())
      .call((axis) => axis.selectAll('.tick line').clone()
        .attr('x2', width - margin.left - margin.right)
        .attr('stroke', '#e1eae5')
        .attr('stroke-dasharray', '2,2'))
      .call((axis) => axis.selectAll('.tick text').attr('fill', '#6d7e79'));
    svg.append('g')
      .attr('fill', '#427a68')
      .selectAll('rect')
      .data(bins)
      .join('rect')
      .attr('x', (bin) => x(bin.x0 ?? 0) + 1)
      .attr('y', (bin) => y(bin.length))
      .attr('width', (bin) => Math.max(0, x(bin.x1 ?? 0) - x(bin.x0 ?? 0) - 2))
      .attr('height', (bin) => y(0) - y(bin.length))
      .attr('rx', 2)
      .append('title')
      .text((bin) => `${bin.x0 ?? 0}%–${bin.x1 ?? 0}%: ${bin.length} ${bin.length === 1 ? 'registro' : 'registros'}`);
  }
}
