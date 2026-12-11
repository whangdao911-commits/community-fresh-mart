import type { ApiErrorCode } from '@fresh/shared';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class AppError extends Error {
  public readonly status: ContentfulStatusCode;
  public readonly code: ApiErrorCode;
  public readonly data: unknown;

  constructor(
    status: ContentfulStatusCode,
    code: ApiErrorCode,
    message: string,
    data: unknown = null,
  ) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}
