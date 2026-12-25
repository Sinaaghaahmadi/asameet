/**
 * Thin re-export of the shared Asa data + session layer.
 * Apps keep `@/lib/server/api` imports; secrets come only from env.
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
