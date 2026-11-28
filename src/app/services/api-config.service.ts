import { Injectable, inject } from '@angular/core';
import { Storage } from '@ionic/storage-angular';
import { Preferences } from '@capacitor/preferences';

const API_CONFIG_KEY = 'api_config';
const LEGACY_API_HOST_KEY = 'api_host';
export const STATIC_XAMPP_PORT = 80;
export const STATIC_GRAPHQL_PORT = 4000;
const API_PATH = '/ionic_api';
const GRAPHQL_PATH = '/graphql';

export interface ApiConfig {
  host: string;
  port: number;
  graphqlPort?: number;
}

@Injectable({ providedIn: 'root' })
export class ApiConfigService {
  private readonly storage = inject(Storage);
  private readonly storageReady: Promise<Storage> = this.storage.create();
  private config: ApiConfig = {
    host: '',
    port: STATIC_XAMPP_PORT,
    graphqlPort: STATIC_GRAPHQL_PORT,
  };

  async initialize(): Promise<void> {
    const storage = await this.storageReady;
    const saved = await storage.get(API_CONFIG_KEY) as ApiConfig | null;
    if (this.isValidConfig(saved)) {
      this.config = {
        host: saved.host,
        port: STATIC_XAMPP_PORT,
        graphqlPort: STATIC_GRAPHQL_PORT,
      };
      return;
    }

    const legacyConfig = await Preferences.get({ key: API_CONFIG_KEY });
    if (legacyConfig.value) {
      try {
        const parsed = JSON.parse(legacyConfig.value) as Partial<ApiConfig>;
        if (this.isValidConfig(parsed)) {
          this.config = {
            host: parsed.host,
            port: STATIC_XAMPP_PORT,
            graphqlPort: STATIC_GRAPHQL_PORT,
          };
          await storage.set(API_CONFIG_KEY, this.config);
          return;
        }
      } catch {
        // Ignore invalid legacy data and try the old host value below.
      }
    }

    const legacyHost = await Preferences.get({ key: LEGACY_API_HOST_KEY });
    if (legacyHost.value && this.isValidHost(legacyHost.value)) {
      this.config = {
        host: legacyHost.value,
        port: STATIC_XAMPP_PORT,
        graphqlPort: STATIC_GRAPHQL_PORT,
      };
      await storage.set(API_CONFIG_KEY, this.config);
    }
  }

  getHost(): string { return this.config.host; }

  getPort(): number { return STATIC_XAMPP_PORT; }

  getXamppPort(): number { return STATIC_XAMPP_PORT; }

  getGraphqlPort(): number { return STATIC_GRAPHQL_PORT; }

  getConfig(): ApiConfig {
    return {
      host: this.config.host,
      port: STATIC_XAMPP_PORT,
      graphqlPort: STATIC_GRAPHQL_PORT,
    };
  }

  async setHost(value: string): Promise<void> {
    const host = value.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (!this.isValidHost(host)) {
      throw new Error('Ingresa localhost o una dirección IPv4 válida, por ejemplo 192.168.0.131.');
    }
    await this.setConfig({
      host,
      port: STATIC_XAMPP_PORT,
      graphqlPort: STATIC_GRAPHQL_PORT,
    });
  }

  async setConfig(value: ApiConfig): Promise<void> {
    const host = value.host.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (!this.isValidHost(host)) {
      throw new Error('Ingresa localhost o una dirección IPv4 válida, por ejemplo 192.168.0.131.');
    }
    const port = value.port ?? STATIC_XAMPP_PORT;
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('Ingresa un puerto válido entre 1 y 65535.');
    }

    this.config = {
      host,
      port: STATIC_XAMPP_PORT,
      graphqlPort: STATIC_GRAPHQL_PORT,
    };
    const storage = await this.storageReady;
    await storage.set(API_CONFIG_KEY, this.config);
  }

  endpoint(file: string): string {
    if (!this.config.host) throw new Error('Configura la IP del servidor en el inicio de sesión.');
    return `http://${this.config.host}:${STATIC_XAMPP_PORT}${API_PATH}/${file}`;
  }

  graphqlEndpoint(): string {
    const host = this.config.host || 'localhost';
    return `http://${host}:${STATIC_GRAPHQL_PORT}${GRAPHQL_PATH}`;
  }

  graphqlFallbackEndpoint(): string {
    const host = this.config.host || 'localhost';
    return `http://${host}:${STATIC_XAMPP_PORT}${API_PATH}/graphql.php`;
  }

  private isValidHost(host: string): boolean {
    if (host.toLowerCase() === 'localhost') return true;
    return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) && !host.split('.').some(part => Number(part) > 255);
  }

  private isValidConfig(value: Partial<ApiConfig> | null): value is ApiConfig {
    return value !== null
      && typeof value.host === 'string'
      && this.isValidHost(value.host)
      && typeof value.port === 'number'
      && Number.isInteger(value.port)
      && value.port >= 1
      && value.port <= 65535;
  }
}
