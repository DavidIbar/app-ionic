import { Injectable, signal } from '@angular/core';

export type ApiRequestState = 'loading' | 'success' | 'error';

export interface ApiRequestStatus {
  operation: string;
  method: string;
  url: string;
  payload: string;
  state: ApiRequestState;
  response: string;
  error: string;
  updatedAt: string;
}

@Injectable({ providedIn: 'root' })
export class ApiStatusService {
  readonly lastRequest = signal<ApiRequestStatus | null>(null);

  start(operation: string, method: string, url: string, payload: unknown): void {
    this.lastRequest.set({
      operation,
      method,
      url,
      payload: this.stringify(this.maskSecrets(payload)),
      state: 'loading',
      response: '',
      error: '',
      updatedAt: new Date().toISOString(),
    });
  }

  success(response: unknown): void {
    this.update({ state: 'success', response: this.stringify(response), error: '' });
  }

  failure(error: unknown): void {
    this.update({ state: 'error', response: '', error: error instanceof Error ? error.message : String(error) });
  }

  private update(values: Partial<ApiRequestStatus>): void {
    const current = this.lastRequest();
    if (current) this.lastRequest.set({ ...current, ...values, updatedAt: new Date().toISOString() });
  }

  private maskSecrets(value: unknown): unknown {
    if (!value || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map((item) => this.maskSecrets(item));

    const masked: Record<string, unknown> = {};
    Object.entries(value).forEach(([key, item]) => {
      masked[key] = /password|token|secret/i.test(key) ? '[oculto]' : this.maskSecrets(item);
    });
    return masked;
  }

  private stringify(value: unknown): string {
    if (value === undefined || value === null || value === '') return 'Sin datos';
    if (typeof value === 'string') return value;
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }
}