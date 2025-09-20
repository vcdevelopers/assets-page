// src/api/http.ts
import axios from "axios";
import type { AxiosError, AxiosInstance, AxiosRequestConfig } from "axios";
import { refreshAccessToken, getAuthState } from "../services/loginService";


// const AccountURL = "http://127.0.0.1:8000";
// const AssetURL = "http://127.0.0.1:8001";
// If operations runs on its own service, use 8002; if same service, keep 8001.
// const OperationURL = "http://127.0.0.1:8001";
// const VendorURL = "http://127.0.0.1:8004";
const AccountURL = "http://192.168.29.141:8000";
const AssetURL = "http://192.168.29.141:8001";
const OperationURL = "http://192.168.29.141:8001";
const VendorURL = "http://192.168.29.141:8004";

/**
 * Create a preconfigured axios instance.
 * - When `multipart` is true, we DON'T set Content-Type so the browser can set the boundary.
 * - `basePath` lets us point an instance at /api or /api/operations etc.
 */
function makeInstance(
  baseURL: string,
  {
    multipart = false,
    basePath = "/api",
  }: { multipart?: boolean; basePath?: string } = {}
) {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (!multipart) headers["Content-Type"] = "application/json";

  const inst = axios.create({
    baseURL: `${baseURL}${basePath}`,
    headers,
    withCredentials: false, // no cookies
  });
  attachAuthInterceptors(inst);
  return inst;
}

/* ======================= Instances ======================= */
export const AccountInstance = makeInstance(AccountURL); // /api
export const AssetInstance = makeInstance(AssetURL); // /api
export const AssetUploadInstance = makeInstance(AssetURL, {
  multipart: true, // lets FormData set proper boundary
}); // /api

export const OperationsInstance = makeInstance(OperationURL, {
  basePath: "/api/operations",
}); // /api/operations
export const OperationsUploadInst = makeInstance(OperationURL, {
  multipart: true,
  basePath: "/api/operations",
}); // /api/operations

export const VendorInstance = makeInstance(VendorURL); // /api

/* ================== Auth/Refresh plumbing ================= */
let isRefreshing = false;
let queue: Array<(t: string | null) => void> = [];

function subscribe(cb: (t: string | null) => void) {
  queue.push(cb);
}
function flush(newToken: string | null) {
  queue.forEach((cb) => cb(newToken));
  queue = [];
}

// only treat these as auth endpoints (avoid refresh loop)
const AUTH_ENDPOINT_RE = /\/api\/(login|token\/refresh|refresh)\//;

function attachAuthInterceptors(instance: AxiosInstance) {
  // attach bearer to every request if present
  instance.interceptors.request.use((config) => {
    const token = getAuthState()?.access_token;
    if (token) (config.headers ||= {})["Authorization"] = `Bearer ${token}`;
    return config;
  });

  // refresh on 401 (except when calling auth itself)
  instance.interceptors.response.use(
    (res) => res,
    async (error: AxiosError) => {
      const status = error?.response?.status;
      const original = error.config as
        | (AxiosRequestConfig & { _retry?: boolean })
        | undefined;

      const url = String(original?.url || "");
      const isAuthEndpoint = AUTH_ENDPOINT_RE.test(url);

      if (status === 401 && original && !original._retry && !isAuthEndpoint) {
        original._retry = true;

        if (!isRefreshing) {
          isRefreshing = true;
          try {
            const newToken = await refreshAccessToken();
            if (newToken) {
              original.headers = original.headers ?? {};
              (original.headers as any)["Authorization"] = `Bearer ${newToken}`;
              flush(newToken); // wake queued requests
              return instance(original);
            } else {
              flush(null);
              return Promise.reject(error);
            }
          } finally {
            isRefreshing = false;
          }
        }

        // wait for the in-flight refresh
        return new Promise((resolve, reject) => {
          subscribe((newToken) => {
            if (!newToken) return reject(error);
            original.headers = original.headers ?? {};
            (original.headers as any)["Authorization"] = `Bearer ${newToken}`;
            resolve(instance(original));
          });
        });
      }

      return Promise.reject(error);
    }
  );
}
