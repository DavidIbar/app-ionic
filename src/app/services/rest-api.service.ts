import { Injectable, inject, signal } from '@angular/core';
import axios, { AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios';
import { ApiConfigService } from './api-config.service';
import { ApiStatusService } from './api-status.service';
import { NetworkService } from './network.service';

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
  private readonly networkService = inject(NetworkService);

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

      if (!this.networkService.isOnline()) {
        throw new Error('Sin conexión a Internet. Se utilizará el almacenamiento en caché local.');
      }

      const response: AxiosResponse<T> = await axios.request<T>({
        url,
        method,
        data: body,
        timeout: 8000,
        headers: { 'Content-Type': 'application/json', ...config?.headers },
        ...config,
      });
      this.apiStatus.success(response.data);
      this.networkService.reportNetworkSuccess();
      return response.data;
    } catch (error: unknown) {
      const message = this.getErrorMessage(error);
      this.lastError.set(message);
      this.apiStatus.failure(message);
      if (this.isNetworkOrTimeoutError(error)) {
        this.networkService.reportNetworkFailure(message);
      }
      throw new Error(message);
    } finally {
      this.activeRequests = Math.max(0, this.activeRequests - 1);
      this.isLoading.set(this.activeRequests > 0);
    }
  }

  private isNetworkOrTimeoutError(error: unknown): boolean {
    if (!this.networkService.isOnline()) return true;
    if (axios.isAxiosError(error)) {
      return error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED' || !error.response;
    }
    return false;
  }

  private getErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<{ message?: string }>;
      if (axiosError.response?.data?.message) return axiosError.response.data.message;
      if (axiosError.response?.status === 404) return 'No se encontró el recurso en el servidor (404). Verifica el archivo PHP y la URL.';
      if (axiosError.response?.status === 405) return 'Método HTTP no permitido (405) en este endpoint.';
      if (axiosError.response?.status === 400) return 'El servidor rechazó los datos enviados (400). Revisa los campos del formulario.';
      if (axiosError.response?.status === 401 || axiosError.response?.status === 403) {
        return 'Sesión expirada o sin permisos (401/403). Vuelve a iniciar sesión.';
      }
      if (axiosError.response && axiosError.response.status >= 500) {
        return 'Error interno del servidor (500). Verifica que MySQL esté activo en XAMPP.';
      }
      if (axiosError.code === 'ECONNABORTED') {
        return 'Tiempo de espera agotado al conectar con el servidor. Verifica tu conexión de red.';
      }
      if (axiosError.code === 'ERR_NETWORK' || !axiosError.response) {
        return 'No se pudo conectar con la API. Verifica la IP del servidor, Apache y tu conexión Wi-Fi.';
      }
    }
    return error instanceof Error ? error.message : 'Ocurrió un error inesperado al comunicarse con el servidor.';
  }
}
