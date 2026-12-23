export class ApiError extends Error {
  constructor(message: string, public status: number, public errors: Record<string, string[]> = {}) { super(message); }
}

export async function api<T = unknown>(path: string, method: "GET" | "POST" | "PUT" | "DELETE" = "GET", body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method, credentials: "same-origin",
      headers: { Accept: "application/json", ...(body && !form ? { "Content-Type": "application/json" } : {}) },
      body: form ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Cannot reach the shop server. Check the network and try again.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const door = path.startsWith("/admin") ? "/admin/login" : "/login";
    if (res.status === 401 && !location.pathname.startsWith(door)) location.href = door;
    const errors = data?.errors ?? {};
    const first = (Object.values(errors)[0] as string[] | undefined)?.[0];
    const fallback = res.status >= 500 ? "The shop server had a problem. Nothing was saved, please try again." : "This could not be done.";
    throw new ApiError(first || (res.status < 500 && data?.message) || fallback, res.status, errors);
  }
  return data as T;
}

export const query = (o: Record<string, string | number | undefined | null | false>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};
