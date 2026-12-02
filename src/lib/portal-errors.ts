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
