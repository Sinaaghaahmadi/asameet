/** Error carrying a machine-readable code the client maps to a localized message. */
export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

export const ERROR_STATUS: Record<string, number> = {
  unauthorized: 401,
  invalid_credentials: 401,
  suspended: 403,
  forbidden: 403,
  invite_required: 403,
  not_found: 404,
  username_taken: 409,
  email_taken: 409,
  meeting_full: 409,
  too_many_accounts: 409,
  too_many_attempts: 429,
  weak_password: 400,
  invalid_username: 400,
  invalid_email: 400,
  invalid_display_name: 400,
  bad_request: 400,
  otp_unavailable: 503,
  delivery_unavailable: 503,
  db_unconfigured: 503,
  livekit_unconfigured: 503,
};
