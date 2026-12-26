import type { Review } from './management'
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly review?: Review,
  ) {
    super(message)
  }
}
