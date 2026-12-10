
/**
 * Centralized API Client for Nestora.
 * Handles:
 * - API base URL
 * - HttpOnly session cookies
 * - Bearer token authentication
 * - Active workspace header
 * - JSON and FormData requests
 * - Structured NestJS errors
 */

export interface ApiErrorResponse {
  statusCode: number;
  message: string | string[];
  error?: string;
}

export interface ApiRequestOptions extends RequestInit {
  params?: Record<string, unknown>;
}

export class ApiError extends Error {
  public statusCode: number;
  public details?: string[];

  constructor(
    message: string,
    statusCode: number,
    details?: string[],
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

class ApiClient {
  private readonly baseUrl: string;
  private token: string | null = null;
  private activeWorkspaceId: string | null = null;
  private unauthorizedListeners: Array<(error: ApiError) => void> = [];

  constructor() {
    const rawUrl = import.meta.env.VITE_API_URL || '/api';

    this.baseUrl = rawUrl.replace(/\/+$/, '');
    this.loadToken();
  }

  public onUnauthorized(listener: (error: ApiError) => void): () => void {
    this.unauthorizedListeners.push(listener);
    return () => {
      this.unauthorizedListeners = this.unauthorizedListeners.filter(
        (l) => l !== listener,
      );
    };
  }

  public notifyUnauthorized(error: ApiError): void {
    for (const listener of this.unauthorizedListeners) {
      try {
        listener(error);
      } catch (err) {
        console.error('Error in unauthorized listener:', err);
      }
    }
  }

  private loadToken(): void {
    try {
      this.token = sessionStorage.getItem('nestora_token');
    } catch {
      this.token = null;
    }
  }

  public setActiveWorkspaceId(id: string | null): void {
    this.activeWorkspaceId = id?.trim() || null;
  }

  public getActiveWorkspaceId(): string | null {
    return this.activeWorkspaceId;
  }

  public setToken(token: string | null): void {
    this.token = token?.trim() || null;

    try {
      if (this.token) {
        sessionStorage.setItem('nestora_token', this.token);
      } else {
        sessionStorage.removeItem('nestora_token');
      }
    } catch {
      // HttpOnly cookie authentication remains available for Web.
    }
  }

  public getToken(): string | null {
    return this.token;
  }

  public clearSession(): void {
    this.setToken(null);
    this.setActiveWorkspaceId(null);
  }

  private buildHeaders(
    customHeaders?: HeadersInit,
    isFormData = false,
  ): Headers {
    const headers = new Headers(customHeaders);

    if (!isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (this.token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    if (
      this.activeWorkspaceId &&
      !headers.has('X-Workspace-Id')
    ) {
      headers.set('X-Workspace-Id', this.activeWorkspaceId);
    }

    return headers;
  }

  private formatUrl(
    endpoint: string,
    params?: Record<string, unknown>,
  ): string {
    const cleanEndpoint = endpoint.replace(/^\/+/, '');
    const url = `${this.baseUrl}/${cleanEndpoint}`;

    if (!params) return url;

    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, String(value));
      }
    }
    const queryString = searchParams.toString();
    return queryString ? `${url}?${queryString}` : url;
  }

  private async parseResponse(
    response: Response,
  ): Promise<unknown> {
    if (response.status === 204) {
      return {};
    }

    const contentType = response.headers.get('content-type');

    if (contentType?.includes('application/json')) {
      try {
        return await response.json();
      } catch {
        return null;
      }
    }

    const text = await response.text();

    if (!text) {
      return null;
    }

    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  private extractError(data: unknown): {
    message: string;
    details?: string[];
  } {
    const fallback = 'An error occurred during API request';

    if (!data || typeof data !== 'object') {
      return { message: fallback };
    }

    const errorData = data as Record<string, unknown>;

    if (Array.isArray(errorData.message)) {
      const details = errorData.message.filter(
        (item): item is string => typeof item === 'string',
      );

      return {
        message: details.join('. ') || fallback,
        details,
      };
    }

    if (typeof errorData.message === 'string') {
      return { message: errorData.message };
    }

    if (typeof errorData.error === 'string') {
      return { message: errorData.error };
    }

    return { message: fallback };
  }

  public async request<T>(
    endpoint: string,
    options: ApiRequestOptions = {},
    isFormData = false,
  ): Promise<T> {
    const url = this.formatUrl(endpoint, options.params);

    const headers = this.buildHeaders(
      options.headers,
      isFormData,
    );

    const config: RequestInit = {
      ...options,
      headers,
      credentials: 'include',
    };

    let response: Response;

    try {
      response = await fetch(url, config);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Network error connecting to Nestora backend';

      throw new ApiError(message, 0);
    }

    const data = await this.parseResponse(response);

    if (!response.ok) {
      const { message, details } = this.extractError(data);
      const apiError = new ApiError(message, response?.status, details);

      if (response.status === 401 && !endpoint.includes('/auth/login')) {
        this.notifyUnauthorized(apiError);
      }

      throw apiError;
    }

    return data as T;
  }

  public get<T>(
    endpoint: string,
    options?: ApiRequestOptions,
  ): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'GET',
    });
  }

  public async getBlob(endpoint: string, params?: Record<string, unknown>): Promise<Blob> {
    const url = this.formatUrl(endpoint, params);
    const headers = this.buildHeaders();
    let response: Response;
    try {
      response = await fetch(url, { method: 'GET', headers, credentials: 'include' });
    } catch (error) {
      throw new ApiError(error instanceof Error ? error.message : 'Network error connecting to Nestora backend', 0);
    }
    if (!response.ok) {
      const data = await this.parseResponse(response);
      const { message, details } = this.extractError(data);
      const apiError = new ApiError(message, response.status, details);
      if (response.status === 401 && !endpoint.includes('/auth/login')) this.notifyUnauthorized(apiError);
      throw apiError;
    }
    return response.blob();
  }

  public post<T>(
    endpoint: string,
    body?: unknown,
    options?: RequestInit,
  ): Promise<T> {
    const isFormData =
      typeof FormData !== 'undefined' &&
      body instanceof FormData;

    return this.request<T>(
      endpoint,
      {
        ...options,
        method: 'POST',
        body:
          body === undefined
            ? undefined
            : isFormData
              ? (body as FormData)
              : JSON.stringify(body),
      },
      isFormData,
    );
  }

  public patch<T>(
    endpoint: string,
    body?: unknown,
    options?: RequestInit,
  ): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body:
        body === undefined
          ? undefined
          : JSON.stringify(body),
    });
  }

  public put<T>(
    endpoint: string,
    body?: unknown,
    options?: RequestInit,
  ): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body:
        body === undefined
          ? undefined
          : JSON.stringify(body),
    });
  }

  public delete<T>(
    endpoint: string,
    options?: RequestInit,
  ): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'DELETE',
    });
  }
}

export const apiClient = new ApiClient();
