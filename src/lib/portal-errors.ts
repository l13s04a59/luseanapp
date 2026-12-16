/** Error with an explicit HTTP status for portal API handlers (403/404/409). */
export class PortalHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "PortalHttpError";
    this.status = status;
  }
}

export function portalErrorStatus(error: unknown, fallback = 400): number {
  return error instanceof PortalHttpError ? error.status : fallback;
}

function looksLikeSchemaMigrationsConflict(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const constraint =
    typeof error === "object" &&
    error !== null &&
    "constraint" in error &&
    typeof (error as { constraint?: unknown }).constraint === "string"
      ? (error as { constraint: string }).constraint
      : "";
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
      ? (error as { code: string }).code
      : "";
  if (constraint === "schema_migrations_pkey") return true;
  if (code === "23505" && /schema_migrations/i.test(message)) return true;
  return /duplicate key value violates unique constraint "schema_migrations_pkey"/i.test(
    message,
  );
}

/**
 * Portal-facing message: never leak raw PG unique_violation on schema_migrations
 * to Pessoas / other forms (migration bookkeeping race or DBeaver double-apply).
 */
export function portalErrorMessage(error: unknown, fallback: string): string {
  if (looksLikeSchemaMigrationsConflict(error)) {
    return "Esquema do banco já atualizado. Recarregue a página.";
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}
