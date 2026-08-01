const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001";
const TOKEN_KEY = "blueprint_token";

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

function getStoredToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getAuthHeaders(): Record<string, string> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

type ApiOptions = Omit<RequestInit, "body"> & { body?: Record<string, unknown> | string };

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const { body, ...rest } = options;
  const resolvedBody = typeof body === "object" && body !== null ? JSON.stringify(body) : (body as string | undefined);
  const token = getStoredToken();
  const res = await fetch(url, {
    ...rest,
    body: resolvedBody,
    headers: { ...getAuthHeaders(), ...(rest.headers as Record<string, string>) } as HeadersInit,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    const message = err.error || err.message || `Request failed ${res.status}`;
    if (res.status === 401 && token && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("blueprint-auth:unauthorized", { detail: { path, message } }));
    }
    throw new ApiError(message, res.status, err);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}
