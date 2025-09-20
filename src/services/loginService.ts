import axios from "axios";
import type { AxiosError, AxiosInstance, AxiosRequestConfig } from "axios";

// const API_BASE = "http://127.0.0.1:8000";
const API_BASE = "http://192.168.29.141:8000";

export interface TenantInfo {
  alias: string;
  client_username: string;
  client_id: number;
  user_id: number;
  username: string;
  site_id?: number; // <- if backend includes this, we’ll store it
}

export interface AuthState {
  token_type: string;
  access_token: string;
  refresh_token?: string | null;
  permissions: Record<string, any>;
  tenant: TenantInfo;
}

export interface CurrentSite {
  tenant: Pick<
    TenantInfo,
    "alias" | "client_username" | "client_id" | "username"
  >;
  user_id: number;
  site_id: number; // <- ensure present
  permissions_present: boolean;
  seen_at: string;
}

const LS_AUTH_KEY = "auth";
const LS_CURRENT_SITE_KEY = "current_site";
const COOKIE_CURRENT_SITE = "current_site";

let authState: AuthState | null = null;

// single base client (no cookies)
export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: false,
});

export function parseError(err: any): string {
  return (
    err?.response?.data?.detail ||
    err?.response?.data?.message ||
    err?.message ||
    "Request failed"
  );
}

export function getAuthState(): AuthState | null {
  return authState;
}
export function isAuthenticated(): boolean {
  return !!authState?.access_token;
}

/* ───────── non-sensitive cookie for site snapshot (no tokens) ───────── */
function setCookie(name: string, value: string, days = 7) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(
    value
  )}; expires=${expires}; path=/; SameSite=Lax`;
}
function getCookie(name: string): string | null {
  const m = document.cookie.match(
    new RegExp("(?:^|; )" + encodeURIComponent(name) + "=([^;]*)")
  );
  return m ? decodeURIComponent(m[1]) : null;
}
function deleteCookie(name: string) {
  document.cookie = `${encodeURIComponent(
    name
  )}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/;`;
}

function buildCurrentSiteSnapshot(st: AuthState): CurrentSite {
  // fall back to 1 if site_id is absent
  const siteId = Number(st.tenant.site_id ?? 1);
  return {
    tenant: {
      alias: st.tenant.alias,
      client_username: st.tenant.client_username,
      client_id: st.tenant.client_id,
      username: st.tenant.username,
    },
    user_id: st.tenant.user_id,
    site_id: Number.isFinite(siteId) ? siteId : 1,
    permissions_present:
      !!st.permissions && Object.keys(st.permissions).length > 0,
    seen_at: new Date().toISOString(),
  };
}

function persistAuth(st: AuthState) {
  localStorage.setItem(LS_AUTH_KEY, JSON.stringify(st));
  localStorage.setItem("permissions", JSON.stringify(st.permissions || {}));
  const site = buildCurrentSiteSnapshot(st);
  localStorage.setItem(LS_CURRENT_SITE_KEY, JSON.stringify(site));
  setCookie(COOKIE_CURRENT_SITE, JSON.stringify(site), 7);
}

function loadAuthFromLocalStorage(): AuthState | null {
  try {
    const raw = localStorage.getItem(LS_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthState;
    if (parsed?.access_token && parsed?.tenant?.alias) return parsed;
  } catch {}
  return null;
}

export function getCurrentSite(): CurrentSite | null {
  try {
    const raw = localStorage.getItem(LS_CURRENT_SITE_KEY);
    if (raw) return JSON.parse(raw) as CurrentSite;
  } catch {}
  try {
    const c = getCookie(COOKIE_CURRENT_SITE);
    return c ? (JSON.parse(c) as CurrentSite) : null;
  } catch {}
  return null;
}

function setAuthFromRefresh(data: any) {
  if (!data || !data.access_token) return false;
  if (!authState) {
    authState = {
      token_type: data.token_type || "Bearer",
      access_token: data.access_token,
      refresh_token: data.refresh_token ?? null,
      permissions:
        data.permissions ||
        JSON.parse(localStorage.getItem("permissions") || "{}"),
      tenant: data.tenant,
    };
  } else {
    authState.access_token = data.access_token;
    if (data.refresh_token !== undefined)
      authState.refresh_token = data.refresh_token;
    if (data.permissions) authState.permissions = data.permissions;
    if (data.tenant) authState.tenant = data.tenant;
  }
  persistAuth(authState);
  return true;
}

/* ───────── shared interceptors for ANY axios instance ───────── */
export function attachAuthInterceptors(instance: AxiosInstance) {
  // request: attach bearer
  instance.interceptors.request.use((config) => {
    const token = authState?.access_token;
    if (token) {
      config.headers = config.headers ?? {};
      (config.headers as any).Authorization = `Bearer ${token}`;
    }
    return config;
  });

  // response: on 401 try localStorage refresh (no cookies)
  instance.interceptors.response.use(
    (res) => res,
    async (error: AxiosError) => {
      const original = error.config as
        | (AxiosRequestConfig & { _retry?: boolean })
        | undefined;

      // Never retry/refresh for auth endpoints themselves
      const url = String(original?.url || "");
      const isAuthEndpoint = /\/api\/(login|token\/refresh|refresh)\//.test(
        url
      );

      // If we are already on /login, don't redirect again; just reject
      const onLoginPage = window.location.pathname.startsWith("/login");

      if (
        error.response?.status === 401 &&
        original &&
        !original._retry &&
        !isAuthEndpoint
      ) {
        original._retry = true;

        const newToken = await refreshAccessToken();
        if (newToken) {
          original.headers = original.headers ?? {};
          (original.headers as any).Authorization = `Bearer ${newToken}`;
          return instance(original);
        }

        if (!onLoginPage) {
          const here =
            window.location.pathname +
            window.location.search +
            window.location.hash;
          const q = new URLSearchParams({ redirect: here }).toString();
          window.location.assign(`/login?${q}`);
        }
      }

      return Promise.reject(error);
    }
  );
}

// Attach to the base api client
attachAuthInterceptors(api);

/* ───────── Auth API (no cookies) ───────── */
export async function getToken(
  username: string,
  password: string,
  clientUsername?: string
): Promise<AuthState | null> {
  try {
    const payload: Record<string, any> = { username, password };
    if (clientUsername?.trim()) {
      payload.client_username = clientUsername.trim();
      sessionStorage.setItem("client_username", clientUsername.trim());
    }
    const { data } = await api.post("/api/login/", payload);

    localStorage.setItem("permissions", JSON.stringify(data.permissions || {}));

    authState = {
      token_type: data.token_type || "Bearer",
      access_token: data.access_token,
      refresh_token: data.refresh_token ?? null, // store refresh in LS
      permissions: data.permissions || {},
      tenant: data.tenant,
    };
    persistAuth(authState);
    return authState;
  } catch (err) {
    console.error("Login failed:", (err as any)?.response?.data || err);
    return null;
  }
}

let refreshInFlight: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
  // If we’re on the login page, skip refreshing entirely
  if (window.location.pathname.startsWith("/login")) return null;

  const rt =
    authState?.refresh_token ||
    JSON.parse(localStorage.getItem(LS_AUTH_KEY) || "null")?.refresh_token;
  if (!rt) return null;

  try {
    if (!refreshInFlight) {
      refreshInFlight = (async () => {
        // Prefer SimpleJWT default if available
        try {
          const { data } = await api.post("/api/token/refresh/", {
            refresh: rt,
          });
          if (setAuthFromRefresh(data)) return authState!.access_token;
        } catch {}

        // Fallback to your legacy body-based refresh
        try {
          const { data } = await api.post("/api/refresh/", {
            refresh_token: rt,
          });
          if (setAuthFromRefresh(data)) return authState!.access_token;
        } catch {}

        return null;
      })().finally(() => (refreshInFlight = null));
    }
    return await refreshInFlight;
  } catch {
    return null;
  }
}

export async function bootstrapAuth(): Promise<boolean> {
  const fromLS = loadAuthFromLocalStorage();
  if (fromLS) {
    authState = fromLS;
    persistAuth(fromLS);
  }
  // Optional: proactive refresh (will be skipped on /login)
  await refreshAccessToken();
  return !!authState;
}

export function logoutLocal() {
  authState = null;
  localStorage.removeItem("permissions");
  sessionStorage.removeItem("client_username");
  localStorage.removeItem(LS_AUTH_KEY);
  localStorage.removeItem(LS_CURRENT_SITE_KEY);
  deleteCookie(COOKIE_CURRENT_SITE);
}

export async function logout(): Promise<void> {
  try {
    await api.post("/api/logout/", {}); // ok if 401/404
  } catch {}
  logoutLocal();
}

window.addEventListener("storage", (e) => {
  if (e.key === LS_AUTH_KEY) {
    const next = loadAuthFromLocalStorage();
    authState = next;
  }
});
