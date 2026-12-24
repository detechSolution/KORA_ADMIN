import type { ApiError, ApiErrorData } from "~/types/api";

import { useStorage } from "~/composables/use-storage";
import { API_ENDPOINTS } from "~/config/constants";
import { useAuthStore } from "~/stores/auth";
import { isApiError } from "~/utils/error";

export type { ApiError } from "~/types/api";

function createApiError(
  message: string,
  status: number,
  statusText: string,
  data?: ApiErrorData,
): ApiError {
  const err = new Error(message) as ApiError;
  err.name = "ApiError";
  err.status = status;
  err.statusText = statusText;
  err.data = data;
  return err;
}

type HttpClientConfig = {
  baseURL: string;
  timeout?: number;
  storage: ReturnType<typeof useStorage>;
};

type UploadProgressHandler = (progress: number) => void;

let isRefreshing = false;
let failedQueue: { resolve: (value?: unknown) => void; reject: (reason?: any) => void }[] = [];

function processQueue(error: Error | null, token: string | null = null) {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    }
    else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
}

function createHttpClient(config: HttpClientConfig) {
  const { baseURL, storage } = config;
  const timeout = config.timeout ?? 10000;

  function getAccessToken(): string | null {
    return storage.getAccessToken();
  }

  async function request<T>(
    endpoint: string,
    options: RequestInit & { _retry?: boolean; onUploadProgress?: UploadProgressHandler } = {},
  ): Promise<T> {
    const controller = new AbortController();
    const isFormData = options.body instanceof FormData;
    const requestTimeout = isFormData ? 10 * 60 * 1000 : timeout;
    const timeoutId = setTimeout(() => controller.abort(), requestTimeout);

    try {
      const accessToken = getAccessToken();
      const { onUploadProgress, ...requestOptions } = options;
      const headers: Record<string, string> = {
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(options.headers as Record<string, string>),
      };

      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const response = isFormData && onUploadProgress
        ? await new Promise<Response>((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open(options.method ?? "GET", `${baseURL}${endpoint}`);
            xhr.timeout = requestTimeout;
            for (const [name, value] of Object.entries(headers)) {
              xhr.setRequestHeader(name, value);
            }
            xhr.upload.onprogress = (event) => {
              if (event.lengthComputable) {
                onUploadProgress(Math.round((event.loaded / event.total) * 100));
              }
            };
            xhr.onload = () => {
              resolve(new Response(xhr.responseText, {
                status: xhr.status,
                statusText: xhr.statusText,
                headers: { "Content-Type": xhr.getResponseHeader("Content-Type") ?? "application/json" },
              }));
            };
            xhr.onerror = () => reject(new TypeError("Network request failed"));
            xhr.ontimeout = () => reject(new Error("Request timeout"));
            xhr.onabort = () => reject(new DOMException("The request was aborted", "AbortError"));
            controller.signal.addEventListener("abort", () => xhr.abort(), { once: true });
            xhr.send(options.body as FormData);
          })
        : await fetch(`${baseURL}${endpoint}`, {
            ...requestOptions,
            signal: controller.signal,
            headers,
          });

      clearTimeout(timeoutId);

      if (!response.ok) {
        let errorData: ApiErrorData = {};
        try {
          errorData = await response.json();
        }
        catch {
          errorData = { message: response.statusText };
        }
        throw createApiError(
          errorData.message || `HTTP ${response.status}: ${response.statusText}`,
          response.status,
          response.statusText,
          errorData,
        );
      }

      return response.json();
    }
    catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("Request timeout");
      }
      // Invalid login credentials belong to the form, not the session-expiry handler.
      if (endpoint === API_ENDPOINTS.AUTH.LOGIN) {
        throw error;
      }
      if (isApiError(error) && error.status === 401 && !options._retry && endpoint !== API_ENDPOINTS.AUTH.REFRESH) {
        const refreshToken = storage.getRefreshToken();
        if (!refreshToken) {
          useAuthStore().setUnAuthorizedError(true);
          void useAuthStore().logout(false);
          throw error;
        }

        if (isRefreshing) {
          return new Promise<unknown>((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then(() => {
              return request<T>(endpoint, { ...options, _retry: true });
            })
            .catch((err) => {
              return Promise.reject(err);
            });
        }

        options._retry = true;
        isRefreshing = true;

        const refreshController = new AbortController();
        const refreshTimeoutId = setTimeout(() => refreshController.abort(), timeout);
        try {
          const refreshResponse = await fetch(`${baseURL}${API_ENDPOINTS.AUTH.REFRESH}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken }),
            signal: refreshController.signal,
          });

          if (!refreshResponse.ok) {
            let errorData: ApiErrorData = {};
            try {
              errorData = await refreshResponse.json();
            }
            catch {
              errorData = { message: refreshResponse.statusText };
            }
            throw createApiError(
              errorData.message || `HTTP ${refreshResponse.status}: ${refreshResponse.statusText}`,
              refreshResponse.status,
              refreshResponse.statusText,
              errorData,
            );
          }

          const refreshData = await refreshResponse.json() as { accessToken?: string; refreshToken?: string; refreshTokenExpiresIn?: number; data?: { accessToken?: string; refreshToken?: string; refreshTokenExpiresIn?: number } };
          const newAccessToken = refreshData.accessToken || refreshData.data?.accessToken;
          const newRefreshToken = refreshData.refreshToken || refreshData.data?.refreshToken;
          const refreshTokenExpiresIn = refreshData.refreshTokenExpiresIn ?? refreshData.data?.refreshTokenExpiresIn;

          if (newAccessToken && newRefreshToken) {
            storage.setTokens(newAccessToken, newRefreshToken, refreshTokenExpiresIn);
            processQueue(null, newAccessToken);
            return await request<T>(endpoint, options);
          }
          else {
            throw new Error("Invalid tokens from refresh calculation");
          }
        }
        catch (refreshError) {
          processQueue(refreshError as Error, null);
          if (isApiError(refreshError) && refreshError.status === 401) {
            useAuthStore().setUnAuthorizedError(true);
            void useAuthStore().logout(false);
          }
          throw refreshError;
        }
        finally {
          clearTimeout(refreshTimeoutId);
          isRefreshing = false;
        }
      }
      if (isApiError(error) && error.status === 401) {
        useAuthStore().setUnAuthorizedError(true);
      }
      throw error;
    }
  }

  return {
    get<T>(endpoint: string, headers?: Record<string, string>): Promise<T> {
      return request<T>(endpoint, { method: "GET", headers });
    },
    post<T>(
      endpoint: string,
      data: any,
      headers?: Record<string, string>,
      onUploadProgress?: UploadProgressHandler,
    ): Promise<T> {
      const body = data instanceof FormData ? data : JSON.stringify(data);
      return request<T>(endpoint, {
        method: "POST",
        body,
        headers,
        onUploadProgress,
      });
    },
    put<T>(
      endpoint: string,
      data: any,
      headers?: Record<string, string>,
    ): Promise<T> {
      const body = data instanceof FormData ? data : JSON.stringify(data);
      return request<T>(endpoint, {
        method: "PUT",
        body,
        headers,
      });
    },
    delete<T>(endpoint: string, data?: unknown, headers?: Record<string, string>): Promise<T> {
      return request<T>(endpoint, {
        method: "DELETE",
        body: data === undefined ? undefined : JSON.stringify(data),
        headers,
      });
    },
    patch<T>(
      endpoint: string,
      data?: any,
      headers?: Record<string, string>,
      onUploadProgress?: UploadProgressHandler,
    ): Promise<T> {
      const body = data instanceof FormData ? data : JSON.stringify(data);
      return request<T>(endpoint, {
        method: "PATCH",
        body,
        headers,
        onUploadProgress,
      });
    },
  };
}

export function useApi() {
  const config = useRuntimeConfig();
  const storage = useStorage();

  return createHttpClient({
    baseURL: config.public.apiBase,
    timeout: Number.parseInt(config.public.apiTimeout),
    storage,
  });
}

export const getHttp = () => useApi();
