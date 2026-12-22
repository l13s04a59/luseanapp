import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE,
  verifySession,
  type SessionPayload,
} from "./auth-session";
import type { PortalSchemaId } from "./portal-schemas";
import { requestHostHeader, tenantFromHost } from "./tenant-host";

export async function getPortalSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  return verifySession(token);
}

/** Host tenant for the current request (null on localhost / grok.bot). */
export async function getRequestTenant(): Promise<PortalSchemaId | null> {
  const h = await headers();
  return tenantFromHost(requestHostHeader(h));
}

/** Require a valid portal session; redirect to login otherwise. */
export async function requirePortalSession(): Promise<SessionPayload> {
  const session = await getPortalSession();
  if (!session) redirect("/portal");
  const tenant = await getRequestTenant();
  if (tenant && session.schema !== tenant) {
    redirect(
      tenant === "casarotaria" || tenant === "lusefin"
        ? `/portal/${tenant}`
        : "/portal",
    );
  }
  return session;
}

/**
 * Require session whose schema_permitido matches the requested schema.
 * Forged schema URLs are rejected (redirect home module).
 * On tenant hosts, path schema must also match the Host label.
 */
export async function requirePortalSchemaAccess(
  schema: string,
): Promise<SessionPayload> {
  const session = await requirePortalSession();
  const tenant = await getRequestTenant();
  if (tenant && schema !== tenant) {
    redirect(`/portal/${tenant}`);
  }
  if (session.schema !== schema) {
    redirect(`/portal/${session.schema}`);
  }
  return session;
}

export function assertSessionSchema(
  session: SessionPayload,
  schema: PortalSchemaId,
): boolean {
  return session.schema === schema;
}
