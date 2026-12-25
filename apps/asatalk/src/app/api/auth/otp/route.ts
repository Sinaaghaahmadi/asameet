import { NextRequest } from "next/server";
import { ApiError, assertSameOrigin, errorResponse } from "@/lib/server/api";
import { getOtpProvider } from "@asa/auth";

/**
 * OTP is reserved for the Kavenegar provider. P0 keeps password auth as the
 * only enabled sign-in path; this route fails closed until the SMS key exists.
 */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    if (!getOtpProvider().enabled) {
      throw new ApiError("otp_unavailable", 503);
    }
    throw new ApiError("otp_unavailable", 503);
  } catch (e) {
    return errorResponse(e);
  }
}
