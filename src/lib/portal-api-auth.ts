import {
  readCookie,
  SESSION_COOKIE,
  verifySession,
  type SessionPayload,
} from "./auth-session";
import { isPortalSchemaId, type PortalSchemaId } from "./portal-schemas";
import { tenantFromRequest } from "./tenant-host";

export type PortalApiAuth =
  | { ok: true; session: SessionPayload; schema: PortalSchemaId }
  | { ok: false; status: number; error: string };

/** Cookie session for portal JSON APIs (no redirect). */
export async function requirePortalApiSession(
  request: Request,
): Promise<PortalApiAuth> {
  const token = readCookie(request.headers.get("cookie"), SESSION_COOKIE);
  const session = await verifySession(token);
  if (!session) {
    return { ok: false, status: 401, error: "Não autenticado." };
  }
  if (!isPortalSchemaId(session.schema)) {
    return { ok: false, status: 403, error: "Schema da sessão inválido." };
  }
  const tenant = tenantFromRequest(request);
  if (tenant && session.schema !== tenant) {
    return {
      ok: false,
      status: 403,
      error: "Sessão inválida para este sistema.",
    };
  }
  return { ok: true, session, schema: session.schema };
}
