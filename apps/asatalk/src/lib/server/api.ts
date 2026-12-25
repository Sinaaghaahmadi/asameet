/**
 * Thin re-export of the shared Asa data + session layer.
 * Asatalk uses the same Supabase Postgres project as Asameet.
 */
export { ApiError, rpc } from "@asa/db";
export {
  SESSION_COOKIE,
  ACCOUNTS_COOKIE,
  MAX_ACCOUNTS,
  sessionToken,
  requireToken,
  assertSameOrigin,
  attachSession,
  clearSession,
  accountTokens,
  attachAccounts,
  userAgentOf,
  errorResponse,
} from "@asa/auth";
