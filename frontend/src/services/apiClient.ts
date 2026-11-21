/**
 * Centralized API Client for Nestora Backend Integration
 * Handles base URL configuration, credentials/cookies, JWT Bearer tokens,
 * JSON serialization, and structured NestJS error extraction.
 */

export interface ApiErrorResponse {
  statusCode: number;
  message: string | string[];
  error?: string;
}

export class ApiError extends Error {
  public statusCode: number;
  public details?: string[];

  constructor(message: string, statusCode: number, details?: string[]) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

class ApiClient {
  private baseUrl: string;
  private token: string | null = null;
  private activeWorkspaceId: string | null = null;

  constructor() {
    const rawUrl = import.meta.env.VITE_API_URL || '/api';
    // Remove trailing slash if present
    this.baseUrl = rawUrl.endsWith('/') ? rawUrl.slice(0, -1) : rawUrl;
    // Load any existing session token from session storage
    try {
      this.token = sessionStorage.getItem('nestora_token');
    } catch {
      this.token = null;
    }
  }

  public setActiveWorkspaceId(id: string | null) {
    this.activeWorkspaceId = id;
  }

  public getActiveWorkspaceId(): string | null {
    return this.activeWorkspaceId;
  }

  public setToken(token: string | null) {
    this.token = token;
    try {
      if (token) {
        sessionStorage.setItem('nestora_token', token);
      } else {
        sessionStorage.removeItem('nestora_token');
      }
    } catch {
      // Ignore sessionStorage errors
    }
  }

  public getToken(): string | null {
    return this.token;
  }

  private buildHeaders(customHeaders?: HeadersInit, isFormData: boolean = false): Headers {
    const headers = new Headers(customHeaders);
    if (!isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }
    if (this.activeWorkspaceId && !headers.has('x-workspace-id')) {
      headers.set('x-workspace-id', this.activeWorkspaceId);
    }
    return headers;
  }

  private formatUrl(endpoint: string): string {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    // If baseUrl is relative and starts with '/', or an absolute HTTP URL:
    return `${this.baseUrl}${cleanEndpoint}`;
  }

  public async request<T>(endpoint: string, options: RequestInit = {}, isFormData: boolean = false): Promise<T> {
    const url = this.formatUrl(endpoint);
    const headers = this.buildHeaders(options.headers, isFormData);

    const config: RequestInit = {
      ...options,
      headers,
      credentials: options.credentials || 'include', // Ensures nestora_session cookie is sent
    };

    let response: Response;
    try {
      response = await fetch(url, config);
    } catch (networkError: unknown) {
      const msg = networkError instanceof Error ? networkError.message : 'Network error connecting to Nestora backend';
      throw new ApiError(msg, 0);
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return {} as T;
    }

    let data: any;
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    } else {
      const text = await response.text();
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (!response.ok) {
      let errorMessage = 'An error occurred during API request';
      let errorDetails: string[] | undefined;

      if (data && typeof data === 'object') {
        if (Array.isArray(data.message)) {
          errorMessage = data.message.join('. ');
          errorDetails = data.message;
        } else if (typeof data.message === 'string') {
          errorMessage = data.message;
        } else if (data.error && typeof data.error === 'string') {
          errorMessage = data.error;
        }
      }

      throw new ApiError(errorMessage, response.status, errorDetails);
    }

    return data as T;
  }

  public get<T>(endpoint: string, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  public post<T>(endpoint: string, body?: any, options?: RequestInit): Promise<T> {
    const isFormData = body instanceof FormData;
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }, isFormData);
  }

  public patch<T>(endpoint: string, body?: any, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  public put<T>(endpoint: string, body?: any, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  public delete<T>(endpoint: string, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();

