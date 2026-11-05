import { AfterViewChecked, ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar } from '@ionic/angular';
import { Router } from '@angular/router';
import { addIcons } from 'ionicons';
import { logOutOutline } from 'ionicons/icons';
import * as d3 from 'd3';
import { AuthService } from '../services/auth.service';
import { AdminDashboard, AdminService } from '../services/admin.service';
import { ApiStatusService } from '../services/api-status.service';
import { NetworkService } from '../services/network.service';
import { NetworkStatusComponent } from '../components/network-status/network-status.component';

@Component({
  selector: 'app-admin',
  templateUrl: './admin.page.html',
  styleUrls: ['./admin.page.scss'],
  imports: [CommonModule, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar, NetworkStatusComponent],
})
export class AdminPage implements OnInit, AfterViewChecked {
  @ViewChild('moodHistogram') private readonly moodHistogram?: ElementRef<HTMLDivElement>;
  public readonly adminService = inject(AdminService);
  private readonly authService = inject(AuthService);
  private readonly networkService = inject(NetworkService);
  private readonly router = inject(Router);
  private readonly changeDetector = inject(ChangeDetectorRef);
  public readonly apiStatus = inject(ApiStatusService);
  public dashboard: AdminDashboard | null = null;
  public errorMessage = '';
  private histogramRendered = false;

  constructor() {
    addIcons({ logOutOutline });
  }

  async ngOnInit(): Promise<void> {
    this.networkService.onReconnect(async () => {
      await this.loadDashboard();
    });
    await this.loadDashboard();
  }

  async loadDashboard(): Promise<void> {
    this.errorMessage = '';
    try {
      this.dashboard = await this.adminService.getDashboard();
      this.histogramRendered = false;
      this.changeDetector.detectChanges();
      this.renderMoodHistogram();
      this.histogramRendered = true;
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo cargar el panel.';
    }
  }

  ngAfterViewChecked(): void {
    if (this.dashboard && this.moodHistogram && !this.histogramRendered) {
      this.renderMoodHistogram();
      this.histogramRendered = true;
    }
  }

  private renderMoodHistogram(): void {
    if (!this.dashboard || !this.moodHistogram) return;
    const container = this.moodHistogram.nativeElement;
    if (!container) return;
    d3.select(container).selectAll('*').remove();
    const values = this.dashboard.records.map((record) => Number(record.mood)).filter((value) => Number.isFinite(value));
    if (!values.length) {
      d3.select(container)
        .append('p')
        .attr('class', 'chart-empty')
        .text('No hay niveles de ánimo válidos para graficar.');
      return;
    }
    const width = Math.max(container.clientWidth - 20, 280);
    const height = 300;
    const margin = { top: 48, right: 18, bottom: 52, left: 42 };
    const bins = d3.bin<number, number>().domain([0, 5]).thresholds([0, 1, 2, 3, 4, 5])(values);
    const maxFrequency = Math.max(d3.max(bins, (bin) => bin.length) ?? 0, 1);
    const x = d3.scaleLinear().domain([0, 5]).range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain([0, maxFrequency]).nice().range([height - margin.bottom, margin.top]);
    const svg = d3.select(container)
      .append('svg')
      .attr('role', 'img')
      .attr('aria-label', `Distribución del ánimo de ${values.length} check-ins`)
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', '100%')
      .attr('height', height);

    svg.append('text')
      .attr('x', margin.left)
      .attr('y', 22)
      .attr('fill', '#20322f')
      .attr('font-size', '16px')
      .attr('font-weight', '600')
      .text('Distribución del ánimo');
    svg.append('g')
      .attr('transform', `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).ticks(5).tickSizeOuter(0))
      .call((axis) => axis.select('.domain').attr('stroke', '#b9cbc2'))
      .call((axis) => axis.append('text')
        .attr('x', width - margin.right)
        .attr('y', 42)
        .attr('fill', '#6d7e79')
        .attr('text-anchor', 'end')
        .text('Ánimo (1–5) →'));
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
      .text((bin) => `Ánimo ${bin.x0 ?? 0}–${bin.x1 ?? 0}: ${bin.length} ${bin.length === 1 ? 'check-in' : 'check-ins'}`);
  }

  async logout(): Promise<void> {
    await this.authService.logout();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
