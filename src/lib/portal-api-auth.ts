import {
  readCookie,
  SESSION_COOKIE,
  verifySession,
  type SessionPayload,
} from "./auth-session";
import { isPortalSchemaId, type PortalSchemaId } from "./portal-schemas";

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
  return { ok: true, session, schema: session.schema };
}
