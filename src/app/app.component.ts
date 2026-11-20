import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { App } from '@capacitor/app';
import { PluginListenerHandle } from '@capacitor/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { ApiConfigService } from './services/api-config.service';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly apiConfig = inject(ApiConfigService);
  private appStateListener: PluginListenerHandle | null = null;

  async ngOnInit(): Promise<void> {
    await this.apiConfig.initialize();
    await this.authService.restoreSession();

    this.appStateListener = await App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void this.authService.restoreSession();
      }
    });
  }

  ngOnDestroy(): void {
    void this.appStateListener?.remove();
  }
}
