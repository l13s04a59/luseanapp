import { isPortalSchemaId, type PortalSchemaId } from "./portal-schemas";

/** Apex used for `{schema}.lusean.com.br` tenant hosts. */
export const TENANT_ROOT_DOMAIN = "lusean.com.br";

/**
 * Normalize Host / X-Forwarded-Host to a bare hostname (lowercase, no port).
 * Takes the first value when the header is a comma-separated list.
 */
export function normalizeHostHeader(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const first = raw.split(",")[0]?.trim().toLowerCase();
  if (!first) return null;

  // IPv6 with brackets: [::1]:3000 → [::1]
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    return end >= 0 ? first.slice(0, end + 1) : first;
  }

  // Strip :port when the suffix is numeric (avoid mangling hostnames).
  const colon = first.lastIndexOf(":");
  if (colon > 0 && /^\d+$/.test(first.slice(colon + 1))) {
    return first.slice(0, colon);
  }
  return first;
}

/**
 * Prefer X-Forwarded-Host (EasyPanel / reverse proxy), then Host.
 * The proxy must overwrite client-supplied X-Forwarded-Host.
 */
export function requestHostHeader(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-host");
  if (forwarded?.trim()) return forwarded;
  return headers.get("host");
}

/**
 * Map `{schema}.lusean.com.br` → portal schema id.
 * Unknown hosts (localhost, *.apps.grok.bot, apex, www) → null (legacy multi-schema behavior).
 */
export function tenantFromHost(
  hostHeader: string | null | undefined,
): PortalSchemaId | null {
  const host = normalizeHostHeader(hostHeader);
  if (!host) return null;

  if (host === TENANT_ROOT_DOMAIN || host === `www.${TENANT_ROOT_DOMAIN}`) {
    return null;
  }

  const suffix = `.${TENANT_ROOT_DOMAIN}`;
  if (!host.endsWith(suffix)) return null;

  const label = host.slice(0, -suffix.length);
  // Single DNS label only: casarotaria.lusean.com.br (not a.b.lusean.com.br).
  if (!label || label.includes(".")) return null;
  if (!isPortalSchemaId(label)) return null;
  return label;
}

/** Resolve tenant schema from a Request / NextRequest (or any headers holder). */
export function tenantFromRequest(request: {
  headers: Headers;
}): PortalSchemaId | null {
  return tenantFromHost(requestHostHeader(request.headers));
}
