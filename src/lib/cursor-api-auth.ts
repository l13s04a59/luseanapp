import { NextResponse } from "next/server";
import {
  requireIdentity,
  type VerifiedIdentity,
} from "../../cursor/identity";

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

/** Verified Cursor identity, or a 401 Response. */
export async function requireCursorIdentity(
  request: Request,
): Promise<VerifiedIdentity | Response> {
  return requireIdentity(request);
}

/**
 * Same as requireCursorIdentity, but rejects preview-stage tokens so
 * preview traffic cannot mutate production data.
 */
export async function requireProductionIdentity(
  request: Request,
): Promise<VerifiedIdentity | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  if (identity.stage === "preview") {
    return NextResponse.json(
      { error: "Identidade de preview não pode gravar dados de produção." },
      { status: 403 },
    );
  }
  return identity;
}

/**
 * Simple per-identity sliding window. Process-local (fine for a single
 * Cursor Apps instance). Returns a 429 Response when over the limit.
 */
export function rateLimitIdentity(
  identity: VerifiedIdentity,
  opts: { key: string; limit: number; windowMs: number },
): Response | null {
  const id = identity.sub || "anonymous";
  const bucketKey = `${opts.key}:${id}`;
  const now = Date.now();
  let bucket = rateBuckets.get(bucketKey);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + opts.windowMs };
    rateBuckets.set(bucketKey, bucket);
  }
  bucket.count += 1;
  if (bucket.count > opts.limit) {
    return NextResponse.json(
      { error: "Muitas requisições. Tente novamente em instantes." },
      {
        status: 429,
        headers: {
          "retry-after": String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))),
        },
      },
    );
  }
  return null;
}

/** Reject oversized JSON bodies before parse (enforced by UTF-8 byte count). */
export async function readJsonBodyLimited<T>(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; body: T } | { ok: false; response: Response }> {
  const tooLarge = () =>
    ({
      ok: false as const,
      response: NextResponse.json(
        { error: "Payload grande demais." },
        { status: 413 },
      ),
    });

  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const n = Number(contentLength);
    if (Number.isFinite(n) && n > maxBytes) {
      return tooLarge();
    }
  }

  let text: string;
  if (request.body) {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel().catch(() => {});
            return tooLarge();
          }
          chunks.push(value);
        }
      }
    } catch {
      return {
        ok: false,
        response: NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 }),
      };
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    text = new TextDecoder("utf-8").decode(merged);
  } else {
    text = await request.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      return tooLarge();
    }
  }

  try {
    return { ok: true, body: JSON.parse(text) as T };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "JSON inválido" }, { status: 400 }),
    };
  }
}
