import type { requirePortalApiSession } from "./portal-api-auth";

export function requireLusefinSession(
  auth: Awaited<ReturnType<typeof requirePortalApiSession>>,
  feature = "Este recurso",
) {
  if (!auth.ok) return auth;
  if (auth.schema !== "lusefin") {
    return {
      ok: false as const,
      status: 403,
      error: `${feature} disponível apenas no ambiente LUSEAN FINANÇAS.`,
    };
  }
  return auth;
}
