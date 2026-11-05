import { Injectable, inject, signal } from '@angular/core';
import axios from 'axios';
import { Preferences } from '@capacitor/preferences';
import { ApiConfigService } from './api-config.service';
import { ApiStatusService } from './api-status.service';
import { NetworkService } from './network.service';

const GRAPHQL_USERS_CACHE_KEY = 'graphql_cache_users_v1';
const GRAPHQL_CHECKINS_CACHE_KEY = 'graphql_cache_checkins_v1';

export interface GraphqlUser {
  id: string;
  name: string;
  email: string;
  role: string;
  is_active: number;
  created_at: string;
  updated_at?: string;
}

export interface GraphqlCheckin {
  id: string;
  user_id: string;
  name: string;
  email: string;
  age: number | null;
  role: string;
  energy: string;
  slept_well: number;
  mood: number;
  stress_level: number;
  movement_minutes: number;
  focus_level: number;
  note: string | null;
  created_at: string;
}

export interface PaginatedUsersResult {
  totalUsers: number;
  users: GraphqlUser[];
  endpoint: string;
  responseTimeMs: number;
  fromCache?: boolean;
}

export interface PaginatedCheckinsResult {
  totalCheckins: number;
  checkins: GraphqlCheckin[];
  endpoint: string;
  responseTimeMs: number;
  fromCache?: boolean;
}

interface CachedUsersPayload {
  totalUsers: number;
  users: GraphqlUser[];
  updatedAt: string;
}

interface CachedCheckinsPayload {
  totalCheckins: number;
  checkins: GraphqlCheckin[];
  updatedAt: string;
}

interface GraphqlResponse<T> {
  data?: T;
  errors?: Array<{ message: string }>;
}

@Injectable({ providedIn: 'root' })
export class GraphqlService {
  private readonly apiConfig = inject(ApiConfigService);
  private readonly apiStatus = inject(ApiStatusService);
  private readonly networkService = inject(NetworkService);

  readonly isLoading = signal(false);
  readonly isUsingCache = signal(false);

  async getPaginatedUsers(params: {
    limit: number;
    offset: number;
    search?: string;
    role?: string;
  }): Promise<PaginatedUsersResult> {
    await this.apiConfig.initialize();
    const endpoint = this.apiConfig.graphqlEndpoint();
    const startTime = performance.now();

    const search = params.search?.trim() || undefined;
    const role = params.role?.trim() || undefined;

    if (!this.networkService.isOnline()) {
      const cached = await this.readUsersFromCache(params, endpoint, startTime);
      if (cached) {
        this.isUsingCache.set(true);
        return cached;
      }
      throw new Error(
        'Sin conexión a Internet y no hay páginas de usuarios guardadas en la caché local.'
      );
    }

    const query = `
      query GetPaginatedUsers($limit: Int!, $offset: Int!, $search: String, $role: String) {
        totalUsers(search: $search, role: $role)
        users(limit: $limit, offset: $offset, search: $search, role: $role) {
          id
          name
          email
          role
          is_active
          created_at
        }
      }
    `;

    const variables = {
      limit: params.limit,
      offset: params.offset,
      search,
      role,
    };

    try {
      const data = await this.executeQuery<{ totalUsers: number; users: GraphqlUser[] }>(
        'GraphQL: Usuarios paginados',
        endpoint,
        query,
        variables,
      );
      const users = data.users ?? [];
      const totalUsers = data.totalUsers ?? 0;
      this.isUsingCache.set(false);
      void this.saveUsersToCache(totalUsers, users);
      return {
        totalUsers,
        users,
        endpoint,
        responseTimeMs: Math.round(performance.now() - startTime),
        fromCache: false,
      };
    } catch (primaryError) {
      try {
        // Fallback para esquema básico de GraphQL sin filtros extendidos en totalUsers
        const fallbackQuery = `
          query GetPaginatedUsersFallback($limit: Int!, $offset: Int!, $search: String) {
            totalUsers
            users(limit: $limit, offset: $offset, search: $search) {
              id
              name
              email
              role
              is_active
              created_at
            }
          }
        `;
        const data = await this.executeQuery<{ totalUsers: number; users: GraphqlUser[] }>(
          'GraphQL: Usuarios paginados',
          endpoint,
          fallbackQuery,
          { limit: params.limit, offset: params.offset, search },
        );
        const users = data.users ?? [];
        const totalUsers = data.totalUsers ?? 0;
        this.isUsingCache.set(false);
        void this.saveUsersToCache(totalUsers, users);
        return {
          totalUsers,
          users,
          endpoint,
          responseTimeMs: Math.round(performance.now() - startTime),
          fromCache: false,
        };
      } catch {
        const cached = await this.readUsersFromCache(params, endpoint, startTime);
        if (cached) {
          this.isUsingCache.set(true);
          return cached;
        }
        throw primaryError instanceof Error
          ? primaryError
          : new Error('No se pudieron consultar los usuarios en GraphQL.');
      }
    }
  }

  async getPaginatedCheckins(params: {
    limit: number;
    offset: number;
    energy?: string;
    search?: string;
  }): Promise<PaginatedCheckinsResult> {
    await this.apiConfig.initialize();
    const endpoint = this.apiConfig.graphqlEndpoint();
    const startTime = performance.now();

    const energy = params.energy?.trim() || undefined;
    const search = params.search?.trim() || undefined;

    if (!this.networkService.isOnline()) {
      const cached = await this.readCheckinsFromCache(params, endpoint, startTime);
      if (cached) {
        this.isUsingCache.set(true);
        return cached;
      }
      throw new Error(
        'Sin conexión a Internet y no hay check-ins de GraphQL guardados en la caché local.'
      );
    }

    const query = `
      query GetPaginatedCheckins($limit: Int!, $offset: Int!, $energy: String, $search: String) {
        totalCheckins(energy: $energy, search: $search)
        checkins(limit: $limit, offset: $offset, energy: $energy, search: $search) {
          id
          user_id
          name
          email
          age
          role
          energy
          slept_well
          mood
          stress_level
          movement_minutes
          focus_level
          note
          created_at
        }
      }
    `;

    const variables = {
      limit: params.limit,
      offset: params.offset,
      energy,
      search,
    };

    try {
      const data = await this.executeQuery<{ totalCheckins: number; checkins: GraphqlCheckin[] }>(
        'GraphQL: Check-ins paginados',
        endpoint,
        query,
        variables,
      );
      const checkins = data.checkins ?? [];
      const totalCheckins = data.totalCheckins ?? 0;
      this.isUsingCache.set(false);
      void this.saveCheckinsToCache(totalCheckins, checkins);
      return {
        totalCheckins,
        checkins,
        endpoint,
        responseTimeMs: Math.round(performance.now() - startTime),
        fromCache: false,
      };
    } catch (primaryError) {
      try {
        const fallbackQuery = `
          query GetPaginatedCheckinsFallback($limit: Int!, $offset: Int!, $energy: String) {
            totalCheckins
            checkins(limit: $limit, offset: $offset, energy: $energy) {
              id
              user_id
              name
              email
              age
              role
              energy
              slept_well
              mood
              stress_level
              movement_minutes
              focus_level
              note
              created_at
            }
          }
        `;
        const data = await this.executeQuery<{ totalCheckins: number; checkins: GraphqlCheckin[] }>(
          'GraphQL: Check-ins paginados',
          endpoint,
          fallbackQuery,
          { limit: params.limit, offset: params.offset, energy },
        );
        const checkins = data.checkins ?? [];
        const totalCheckins = data.totalCheckins ?? 0;
        this.isUsingCache.set(false);
        void this.saveCheckinsToCache(totalCheckins, checkins);
        return {
          totalCheckins,
          checkins,
          endpoint,
          responseTimeMs: Math.round(performance.now() - startTime),
          fromCache: false,
        };
      } catch {
        const cached = await this.readCheckinsFromCache(params, endpoint, startTime);
        if (cached) {
          this.isUsingCache.set(true);
          return cached;
        }
        throw primaryError instanceof Error
          ? primaryError
          : new Error('No se pudieron consultar los check-ins en GraphQL.');
      }
    }
  }

  private async saveUsersToCache(totalUsers: number, incomingUsers: GraphqlUser[]): Promise<void> {
    if (!incomingUsers.length) return;
    try {
      const existing = await Preferences.get({ key: GRAPHQL_USERS_CACHE_KEY });
      const byId = new Map<string, GraphqlUser>();
      if (existing.value) {
        const parsed = JSON.parse(existing.value) as CachedUsersPayload;
        for (const u of parsed.users ?? []) {
          byId.set(String(u.id), u);
        }
      }
      for (const u of incomingUsers) {
        byId.set(String(u.id), u);
      }
      const merged = Array.from(byId.values()).slice(0, 250);
      const payload: CachedUsersPayload = {
        totalUsers: Math.max(totalUsers, merged.length),
        users: merged,
        updatedAt: new Date().toISOString(),
      };
      await Preferences.set({
        key: GRAPHQL_USERS_CACHE_KEY,
        value: JSON.stringify(payload),
      });
    } catch (err) {
      console.warn('No se pudo guardar la caché GraphQL de usuarios:', err);
    }
  }

  private async readUsersFromCache(
    params: { limit: number; offset: number; search?: string; role?: string },
    endpoint: string,
    startTime: number,
  ): Promise<PaginatedUsersResult | null> {
    try {
      const raw = await Preferences.get({ key: GRAPHQL_USERS_CACHE_KEY });
      if (!raw.value) return null;
      const parsed = JSON.parse(raw.value) as CachedUsersPayload;
      if (!Array.isArray(parsed.users) || parsed.users.length === 0) return null;

      let filtered = parsed.users;
      const search = params.search?.trim().toLowerCase();
      const role = params.role?.trim().toUpperCase();
      if (search) {
        filtered = filtered.filter(
          (u) =>
            u.name.toLowerCase().includes(search) ||
            u.email.toLowerCase().includes(search),
        );
      }
      if (role) {
        filtered = filtered.filter((u) => u.role.toUpperCase() === role);
      }

      const paged = filtered.slice(params.offset, params.offset + params.limit);
      return {
        totalUsers: search || role ? filtered.length : filtered.length,
        users: paged.length ? paged : filtered.slice(0, params.limit),
        endpoint,
        responseTimeMs: Math.round(performance.now() - startTime),
        fromCache: true,
      };
    } catch {
      return null;
    }
  }

  private async saveCheckinsToCache(
    totalCheckins: number,
    incomingCheckins: GraphqlCheckin[],
  ): Promise<void> {
    if (!incomingCheckins.length) return;
    try {
      const existing = await Preferences.get({ key: GRAPHQL_CHECKINS_CACHE_KEY });
      const byId = new Map<string, GraphqlCheckin>();
      if (existing.value) {
        const parsed = JSON.parse(existing.value) as CachedCheckinsPayload;
        for (const c of parsed.checkins ?? []) {
          byId.set(String(c.id), c);
        }
      }
      for (const c of incomingCheckins) {
        byId.set(String(c.id), c);
      }
      const merged = Array.from(byId.values()).slice(0, 250);
      const payload: CachedCheckinsPayload = {
        totalCheckins: Math.max(totalCheckins, merged.length),
        checkins: merged,
        updatedAt: new Date().toISOString(),
      };
      await Preferences.set({
        key: GRAPHQL_CHECKINS_CACHE_KEY,
        value: JSON.stringify(payload),
      });
    } catch (err) {
      console.warn('No se pudo guardar la caché GraphQL de check-ins:', err);
    }
  }

  private async readCheckinsFromCache(
    params: { limit: number; offset: number; energy?: string; search?: string },
    endpoint: string,
    startTime: number,
  ): Promise<PaginatedCheckinsResult | null> {
    try {
      const raw = await Preferences.get({ key: GRAPHQL_CHECKINS_CACHE_KEY });
      if (!raw.value) return null;
      const parsed = JSON.parse(raw.value) as CachedCheckinsPayload;
      if (!Array.isArray(parsed.checkins) || parsed.checkins.length === 0) return null;

      let filtered = parsed.checkins;
      const search = params.search?.trim().toLowerCase();
      const energy = params.energy?.trim().toLowerCase();
      if (search) {
        filtered = filtered.filter(
          (c) =>
            (c.name && c.name.toLowerCase().includes(search)) ||
            (c.email && c.email.toLowerCase().includes(search)) ||
            (c.note && c.note.toLowerCase().includes(search)),
        );
      }
      if (energy) {
        filtered = filtered.filter((c) => c.energy.toLowerCase() === energy);
      }

      const paged = filtered.slice(params.offset, params.offset + params.limit);
      return {
        totalCheckins: filtered.length,
        checkins: paged.length ? paged : filtered.slice(0, params.limit),
        endpoint,
        responseTimeMs: Math.round(performance.now() - startTime),
        fromCache: true,
      };
    } catch {
      return null;
    }
  }

  private async executeQuery<T>(
    operationName: string,
    endpoint: string,
    query: string,
    variables: Record<string, unknown>,
  ): Promise<T> {
    this.isLoading.set(true);
    this.apiStatus.start(operationName, 'POST', endpoint, { query: query.trim(), variables });

    try {
      if (!this.networkService.isOnline()) {
        throw new Error('Dispositivo sin conexión. Consultando caché local de GraphQL.');
      }

      const response = await axios.post<GraphqlResponse<T>>(
        endpoint,
        { query, variables },
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: 8000,
        },
      );

      if (response.data.errors?.length) {
        const message = response.data.errors.map((e) => e.message).join(' | ');
        throw new Error(message);
      }

      if (!response.data.data) {
        throw new Error('El servidor GraphQL no devolvió datos.');
      }

      this.apiStatus.success(response.data.data);
      this.networkService.reportNetworkSuccess();
      return response.data.data;
    } catch (error) {
      const message = axios.isAxiosError(error) && (error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED')
        ? `No se pudo conectar al servidor GraphQL en ${endpoint}. Asegúrate de ejecutar "npm start" en la raíz del proyecto (puerto 4000).`
        : error instanceof Error
          ? error.message
          : 'Error inesperado al consultar GraphQL.';
      this.apiStatus.failure(message);
      if (axios.isAxiosError(error) && (error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED')) {
        this.networkService.reportNetworkFailure(message);
      }
      throw new Error(message);
    } finally {
      this.isLoading.set(false);
    }
  }
}
