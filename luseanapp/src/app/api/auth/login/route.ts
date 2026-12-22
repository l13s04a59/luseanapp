import { NextResponse } from "next/server";
import {
  hasSessionSecret,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
} from "@/lib/auth-session";
import { authenticateUser } from "@/lib/auth-user";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import {
  assertLoginAllowed,
  clientIpFromRequest,
  recordLoginFailure,
  recordLoginSuccess,
} from "@/lib/login-throttle";
import { isPortalSchemaId } from "@/lib/portal-schemas";
import { tenantFromRequest } from "@/lib/tenant-host";

export const runtime = "nodejs";

const MAX_LOGIN_BODY = 8 * 1024;

export async function POST(request: Request) {
  try {
    if (!hasSessionSecret()) {
      return NextResponse.json(
        {
          error:
            "Sessão do portal indisponível: defina LUSEAN_SESSION_SECRET no ambiente.",
        },
        { status: 503 },
      );
    }

    const parsed = await readJsonBodyLimited<{
      login?: string;
      password?: string;
      expectedSchema?: string;
    }>(request, MAX_LOGIN_BODY);
    if (!parsed.ok) return parsed.response;

    const body =
      parsed.body && typeof parsed.body === "object" ? parsed.body : {};
    const login = typeof body.login === "string" ? body.login : "";
    const password = typeof body.password === "string" ? body.password : "";
    const expectedSchema =
      typeof body.expectedSchema === "string" ? body.expectedSchema : "";
    const ip = clientIpFromRequest(request);
    const tenant = tenantFromRequest(request);

    if (!login.trim() || !password) {
      return NextResponse.json(
        { error: "Informe login e senha." },
        { status: 400 },
      );
    }

    const blocked = assertLoginAllowed(ip, login);
    if (blocked) {
      return NextResponse.json({ error: blocked }, { status: 429 });
    }

    const user = await authenticateUser(login, password);
    if (!user) {
      recordLoginFailure(ip, login);
      return NextResponse.json(
        { error: "Login ou senha inválidos." },
        { status: 401 },
      );
    }

    // Host tenant (e.g. casarotaria.lusean.com.br): reject cross-schema login.
    // Hosts without a tenant label (localhost, *.apps.grok.bot) keep legacy behavior.
    if (tenant && user.schema !== tenant) {
      recordLoginFailure(ip, login);
      return NextResponse.json(
        { error: "Login ou senha inválidos." },
        { status: 401 },
      );
    }

    // Cover login: only the schema_permitido matching expectedSchema.
    if (
      expectedSchema &&
      isPortalSchemaId(expectedSchema) &&
      user.schema !== expectedSchema
    ) {
      recordLoginFailure(ip, login);
      return NextResponse.json(
        { error: "Login ou senha inválidos." },
        { status: 401 },
      );
    }

    recordLoginSuccess(ip, login);

    const token = await signSession({
      userId: user.id,
      login: user.login,
      schema: user.schema,
    });

    const res = NextResponse.json({
      ok: true,
      schema: user.schema,
      redirect: `/portal/${user.schema}`,
    });
    // Host-only cookie (no Domain=) — isolates sessions across *.lusean.com.br.
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    return res;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro no login";
    const safe = /password|connection string|SASL|authentication/i.test(message)
      ? "Falha ao autenticar. Verifique LUSEAN_URL no servidor."
      : message.replace(/postgresql:\/\/[^\s]+/gi, "[redacted]");
    return NextResponse.json({ error: safe }, { status: 500 });
  }
}
