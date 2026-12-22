import { NextResponse, type NextRequest } from "next/server";
import {
  readCookie,
  SESSION_COOKIE,
  sessionCookieOptions,
  verifySession,
} from "@/lib/auth-session";
import { isPortalSchemaId } from "@/lib/portal-schemas";
import { tenantFromRequest } from "@/lib/tenant-host";

function hasCoverLogin(
  schema: string | null | undefined,
): schema is "casarotaria" | "lusefin" {
  return schema === "casarotaria" || schema === "lusefin";
}

function portalLoginPath(tenant: ReturnType<typeof tenantFromRequest>): string {
  return hasCoverLogin(tenant) ? `/portal/${tenant}` : "/portal";
}

function clearSessionRedirect(request: NextRequest, pathname = "/portal") {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const res = NextResponse.redirect(url);
  res.cookies.set(SESSION_COOKIE, "", {
    ...sessionCookieOptions(0),
    maxAge: 0,
  });
  return res;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const tenant = tenantFromRequest(request);

  // Cover hosts: login lives on /portal/{schema} (cover + app).
  if (pathname === "/portal" && hasCoverLogin(tenant)) {
    const url = request.nextUrl.clone();
    url.pathname = `/portal/${tenant}`;
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Login page + auth endpoints stay public (login still gates schema vs Host).
  if (pathname === "/portal" || pathname.startsWith("/api/auth/")) {
    if (pathname === "/portal" && tenant) {
      const token = readCookie(request.headers.get("cookie"), SESSION_COOKIE);
      const session = await verifySession(token);
      if (session && session.schema !== tenant) {
        return clearSessionRedirect(request, portalLoginPath(tenant));
      }
    }
    return NextResponse.next();
  }

  const token = readCookie(request.headers.get("cookie"), SESSION_COOKIE);
  const session = await verifySession(token);

  // On a tenant host, session schema must match the Host label.
  if (tenant && session && session.schema !== tenant) {
    if (pathname.startsWith("/api/portal/")) {
      const res = NextResponse.json(
        { error: "Sessão inválida para este sistema." },
        { status: 403 },
      );
      res.cookies.set(SESSION_COOKIE, "", {
        ...sessionCookieOptions(0),
        maxAge: 0,
      });
      return res;
    }
    return clearSessionRedirect(request, portalLoginPath(tenant));
  }

  // /portal/:schema — require session; reject forged schema
  const schemaMatch = pathname.match(/^\/portal\/([^/]+)\/?$/);
  if (schemaMatch) {
    const schema = schemaMatch[1]!;
    if (!isPortalSchemaId(schema)) {
      return NextResponse.next(); // let [schema] page 404
    }

    // Path option A: on tenant host, path schema must equal Host schema.
    if (tenant && schema !== tenant) {
      const url = request.nextUrl.clone();
      url.pathname = `/portal/${tenant}`;
      url.search = "";
      return NextResponse.redirect(url);
    }

    if (!session) {
      // Cover/login for Casa Rotária and LuseFin is the same path as the app.
      if (hasCoverLogin(schema)) {
        return NextResponse.next();
      }
      const url = request.nextUrl.clone();
      url.pathname = "/portal";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    if (session.schema !== schema) {
      const url = request.nextUrl.clone();
      url.pathname = `/portal/${session.schema}`;
      url.search = "";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  // Portal data APIs
  if (pathname.startsWith("/api/portal/")) {
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/portal/:path*", "/api/portal/:path*", "/api/auth/:path*"],
};
