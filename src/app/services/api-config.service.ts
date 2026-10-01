import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

const API_HOST_KEY = 'api_host';
const API_PORT = 80; // Puerto HTTP de Apache/PHP; MySQL usa 3304 en el servidor.
const API_PATH = '/ionic_api';

@Injectable({ providedIn: 'root' })
export class ApiConfigService {
  private host = '';

  async initialize(): Promise<void> {
    const saved = await Preferences.get({ key: API_HOST_KEY });
    this.host = saved.value ?? '';
  }

  getHost(): string { return this.host; }

  async setHost(value: string): Promise<void> {
    const host = value.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) || host.split('.').some(part => Number(part) > 255)) {
      throw new Error('Ingresa una dirección IPv4 válida, por ejemplo 192.168.0.131.');
    }
    this.host = host;
    await Preferences.set({ key: API_HOST_KEY, value: host });
  }

  endpoint(file: string): string {
    if (!this.host) throw new Error('Configura la IP del servidor en el inicio de sesión.');
    return `http://${this.host}:${API_PORT}${API_PATH}/${file}`;
  }
}
