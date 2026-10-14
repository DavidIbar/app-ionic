import { Capacitor, CapacitorHttp } from '@capacitor/core';
import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';

const nativeHttpAdapter: AxiosAdapter = async (
  config: InternalAxiosRequestConfig,
): Promise<AxiosResponse> => {
  const timeout = config.timeout ?? 10000;
  const params = Object.entries(config.params ?? {}).reduce<Record<string, string | string[]>>((result, [key, value]) => {
    if (value !== undefined && value !== null) {
      result[key] = Array.isArray(value) ? value.map(String) : String(value);
    }
    return result;
  }, {});

  try {
    const response = await CapacitorHttp.request({
      url: config.url ?? '',
      method: config.method?.toUpperCase(),
      headers: AxiosHeaders.from(config.headers).toJSON(true),
      params,
      data: config.data,
      connectTimeout: timeout,
      readTimeout: timeout,
      responseType: config.responseType === 'json' ? 'json' : 'text',
    });

    const axiosResponse: AxiosResponse = {
      data: response.data,
      status: response.status,
      statusText: '',
      headers: AxiosHeaders.from(response.headers),
      config,
      request: response,
    };
    const validateStatus = config.validateStatus ?? ((status: number) => status >= 200 && status < 300);

    if (!validateStatus(response.status)) {
      throw new AxiosError(
        `Request failed with status code ${response.status}`,
        response.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
        config,
        response,
        axiosResponse,
      );
    }

    return axiosResponse;
  } catch (error) {
    if (axios.isAxiosError(error)) throw error;
    throw AxiosError.from(error, AxiosError.ERR_NETWORK, config);
  }
};

export function configureAxiosForCapacitor(): void {
  if (Capacitor.isNativePlatform()) {
    axios.defaults.adapter = nativeHttpAdapter;
  }
}
