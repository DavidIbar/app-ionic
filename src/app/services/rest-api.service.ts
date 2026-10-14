import { Injectable, inject, signal } from '@angular/core';
import axios, { AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios';
import { ApiConfigService } from './api-config.service';
import { ApiStatusService } from './api-status.service';

/**
 * Reusable REST client for Ionic/Angular.
 *
 * The endpoint argument is a PHP file name (for example, "checkin_history.php")
 * or a relative API resource path. The matching server endpoint must exist.
 */
@Injectable({ providedIn: 'root' })
export class RestApiService {
  private readonly apiConfig = inject(ApiConfigService);
  private readonly apiStatus = inject(ApiStatusService);

  readonly isLoading = signal(false);
  readonly lastError = signal<string | null>(null);
  private activeRequests = 0;

  async get<T>(endpoint: string, params?: Record<string, unknown>, config?: AxiosRequestConfig): Promise<T> {
    return this.request<T>('GET', endpoint, undefined, { ...config, params: { ...params, ...config?.params } });
  }

  async post<T, B = unknown>(endpoint: string, body: B, config?: AxiosRequestConfig): Promise<T> {
    return this.request<T>('POST', endpoint, body, config);
  }

  async put<T, B = unknown>(endpoint: string, body: B, config?: AxiosRequestConfig): Promise<T> {
    return this.request<T>('PUT', endpoint, body, config);
  }

  async patch<T, B = unknown>(endpoint: string, body: Partial<B>, config?: AxiosRequestConfig): Promise<T> {
    return this.request<T>('PATCH', endpoint, body, config);
  }

  async delete<T>(endpoint: string, config?: AxiosRequestConfig): Promise<T> {
    return this.request<T>('DELETE', endpoint, undefined, config);
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    endpoint: string,
    body?: unknown,
    config?: AxiosRequestConfig,
  ): Promise<T> {
    this.activeRequests += 1;
    this.isLoading.set(this.activeRequests > 0);
    this.lastError.set(null);

    try {
      await this.apiConfig.initialize();
      const url = this.apiConfig.endpoint(endpoint);
      this.apiStatus.start(`${method} ${endpoint}`, method, url, body ?? config?.params ?? {});
      const response: AxiosResponse<T> = await axios.request<T>({
        url,
        method,
        data: body,
        timeout: 10000,
        headers: { 'Content-Type': 'application/json', ...config?.headers },
        ...config,
      });
      this.apiStatus.success(response.data);
      return response.data;
    } catch (error: unknown) {
      const message = this.getErrorMessage(error);
      this.lastError.set(message);
      this.apiStatus.failure(message);
      throw new Error(message);
    } finally {
      this.activeRequests = Math.max(0, this.activeRequests - 1);
      this.isLoading.set(this.activeRequests > 0);
    }
  }

  private getErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<{ message?: string }>;
      if (axiosError.response?.data?.message) return axiosError.response.data.message;
      if (axiosError.response?.status === 404) return 'API endpoint not found (404). Check the PHP file and URL.';
      if (axiosError.response?.status === 405) return 'HTTP method not allowed (405). The API does not support this method.';
      if (axiosError.response?.status === 400) return 'The server rejected the request (400). Check the JSON payload.';
      if (axiosError.response?.status === 401 || axiosError.response?.status === 403) {
        return 'Access denied. Check the session token and permissions.';
      }
      if (axiosError.code === 'ECONNABORTED') return 'The request timed out. Check the server and network.';
      if (axiosError.code === 'ERR_NETWORK') {
        return 'Could not connect to the API. Check the server IP, Apache, firewall, and Wi-Fi network.';
      }
    }
    return error instanceof Error ? error.message : 'An unexpected API error occurred.';
  }
}
