import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonIcon,
  IonSpinner,
  IonRefresher,
  IonRefresherContent,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  serverOutline,
  searchOutline,
  refreshOutline,
  peopleOutline,
  heartOutline,
  chevronBackOutline,
  chevronForwardOutline,
  playSkipBackOutline,
  playSkipForwardOutline,
  flashOutline,
  closeCircleOutline,
} from 'ionicons/icons';
import {
  GraphqlCheckin,
  GraphqlService,
  GraphqlUser,
} from '../services/graphql.service';
import {
  ApiConfigService,
  STATIC_GRAPHQL_PORT,
  STATIC_XAMPP_PORT,
} from '../services/api-config.service';
import { ApiStatusComponent } from '../components/api-status/api-status.component';
import { NetworkStatusComponent } from '../components/network-status/network-status.component';
import { NetworkService } from '../services/network.service';

export type DatasetMode = 'users' | 'checkins';

@Component({
  selector: 'app-graphql-paginator',
  templateUrl: './graphql-paginator.page.html',
  styleUrls: ['./graphql-paginator.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonIcon,
    IonSpinner,
    IonRefresher,
    IonRefresherContent,
    ApiStatusComponent,
    NetworkStatusComponent,
  ],
})
export class GraphqlPaginatorPage implements OnInit {
  public readonly graphqlService = inject(GraphqlService);
  private readonly apiConfig = inject(ApiConfigService);
  private readonly networkService = inject(NetworkService);
  private readonly cdr = inject(ChangeDetectorRef);

  public mode: DatasetMode = 'users';
  public users: GraphqlUser[] = [];
  public checkins: GraphqlCheckin[] = [];

  public totalRecords = 0;
  public currentPage = 1;
  public pageSize = 25;
  public readonly pageSizes = [10, 25, 50, 100];
  public jumpPageInput: number | null = null;

  public searchQuery = '';
  public roleFilter = '';
  public energyFilter = '';

  public isLoading = false;
  public errorMessage = '';
  public responseTimeMs = 0;

  public readonly xamppPort = STATIC_XAMPP_PORT;
  public readonly graphqlPort = STATIC_GRAPHQL_PORT;

  constructor() {
    addIcons({
      serverOutline,
      searchOutline,
      refreshOutline,
      peopleOutline,
      heartOutline,
      chevronBackOutline,
      chevronForwardOutline,
      playSkipBackOutline,
      playSkipForwardOutline,
      flashOutline,
      closeCircleOutline,
    });
  }

  async ngOnInit(): Promise<void> {
    await this.apiConfig.initialize();
    this.networkService.onReconnect(async () => {
      await this.loadPage(this.currentPage);
    });
    await this.loadPage(1);
  }

  get graphqlEndpoint(): string {
    return this.apiConfig.graphqlEndpoint();
  }

  get xamppEndpoint(): string {
    const host = this.apiConfig.getHost() || 'localhost';
    return `http://${host}:${this.xamppPort}/ionic_api/`;
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalRecords / this.pageSize));
  }

  get currentOffset(): number {
    return (this.currentPage - 1) * this.pageSize;
  }

  get rangeStart(): number {
    if (this.totalRecords === 0) return 0;
    return this.currentOffset + 1;
  }

  get rangeEnd(): number {
    return Math.min(this.totalRecords, this.currentOffset + this.pageSize);
  }

  get visiblePages(): number[] {
    const total = this.totalPages;
    const current = this.currentPage;
    const delta = 2;
    const pages: number[] = [];

    const start = Math.max(1, current - delta);
    const end = Math.min(total, current + delta);

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }

  async switchMode(newMode: DatasetMode): Promise<void> {
    if (this.mode === newMode) return;
    this.mode = newMode;
    this.currentPage = 1;
    await this.loadPage(1);
  }

  async onSearchSubmit(): Promise<void> {
    await this.loadPage(1);
  }

  async clearFilters(): Promise<void> {
    this.searchQuery = '';
    this.roleFilter = '';
    this.energyFilter = '';
    await this.loadPage(1);
  }

  async onPageSizeChange(newSize: number): Promise<void> {
    this.pageSize = Number(newSize);
    await this.loadPage(1);
  }

  async onFilterChange(): Promise<void> {
    await this.loadPage(1);
  }

  async goToPage(page: number): Promise<void> {
    const target = Math.max(1, Math.min(this.totalPages, Math.floor(page)));
    if (target === this.currentPage && (this.users.length > 0 || this.checkins.length > 0)) {
      return;
    }
    await this.loadPage(target);
  }

  async jumpToPage(): Promise<void> {
    if (!this.jumpPageInput || !Number.isFinite(this.jumpPageInput)) return;
    const target = Math.max(1, Math.min(this.totalPages, Math.floor(this.jumpPageInput)));
    this.jumpPageInput = null;
    await this.loadPage(target);
  }

  async refresh(event?: CustomEvent): Promise<void> {
    await this.loadPage(this.currentPage);
    event?.detail.complete();
  }

  public energyLabel(energy: string): string {
    if (energy === 'high') return 'Alta';
    if (energy === 'low') return 'Baja';
    return 'Media';
  }

  public formatDate(value?: string): string {
    if (!value) return '—';
    const parsed = Number(value) ? new Date(Number(value)) : new Date(value);
    if (Number.isNaN(parsed.getTime())) return value.slice(0, 10);
    return parsed.toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  private async loadPage(page: number): Promise<void> {
    this.currentPage = page;
    this.isLoading = true;
    this.errorMessage = '';

    try {
      if (this.mode === 'users') {
        const result = await this.graphqlService.getPaginatedUsers({
          limit: this.pageSize,
          offset: this.currentOffset,
          search: this.searchQuery,
          role: this.roleFilter,
        });
        this.users = result.users;
        this.totalRecords = result.totalUsers;
        this.responseTimeMs = result.responseTimeMs;
      } else {
        const result = await this.graphqlService.getPaginatedCheckins({
          limit: this.pageSize,
          offset: this.currentOffset,
          energy: this.energyFilter,
          search: this.searchQuery,
        });
        this.checkins = result.checkins;
        this.totalRecords = result.totalCheckins;
        this.responseTimeMs = result.responseTimeMs;
      }
    } catch (error) {
      this.errorMessage = error instanceof Error
        ? error.message
        : 'No se pudieron consultar los datos desde GraphQL.';
      this.users = [];
      this.checkins = [];
    } finally {
      this.isLoading = false;
      this.cdr.markForCheck();
    }
  }
}
