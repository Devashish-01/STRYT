import { toCamel } from "./caseMap";

export interface ApiErrorShape {
  code: string;
  message: string;
  fields?: Record<string, string>;
  request_id?: string;
}

export class ApiError extends Error {
  code: string;
  status: number;
  fields?: Record<string, string>;
  requestId?: string;

  constructor(status: number, body: ApiErrorShape) {
    super(body.message || "Request failed");
    this.name = "ApiError";
    this.status = status;
    this.code = body.code || "INTERNAL";
    this.fields = body.fields;
    this.requestId = body.request_id;
  }
}

export interface Page<T> {
  data: T[];
  page: { next_cursor: string | null; has_more: boolean };
}

const DEFAULT_LIMIT = 20;

export function cursorToRange(cursor?: string | null, limit = DEFAULT_LIMIT) {
  const from = cursor ? parseInt(cursor, 10) || 0 : 0;
  const to = from + limit - 1;
  return { from, to, limit };
}

export function toPage<T>(
  rows: unknown[] | null,
  count: number | null,
  from: number,
  limit = DEFAULT_LIMIT,
): Page<T> {
  const data = toCamel<T[]>(rows ?? []);
  const nextStart = from + (rows?.length ?? 0);
  const hasMore = count != null ? nextStart < count : (rows?.length ?? 0) === limit;
  return {
    data,
    page: { next_cursor: hasMore ? String(nextStart) : null, has_more: hasMore },
  };
}

export function toApiError(err: unknown, fallbackStatus = 400): ApiError {
  const e = err as { code?: string; message?: string; details?: string } | null;
  const code = e?.code ?? "INTERNAL";
  const message = e?.message ?? "Something went wrong";
  return new ApiError(fallbackStatus, { code, message });
}

export function throwIfError(error: unknown): void {
  if (error) throw toApiError(error);
}
