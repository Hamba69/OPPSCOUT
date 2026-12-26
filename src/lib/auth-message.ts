interface AuthFailure { message: string; code?: string }

export function isUnconfirmedEmail(error: AuthFailure): boolean {
  return error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message);
}

/** Sign-in and sign-up errors in plain words, each saying what to do next. */
export function authErrorMessage(error: AuthFailure): string {
  const { code = "", message } = error;
  if (isUnconfirmedEmail(error)) return "Your email is not confirmed yet. Open the link we emailed you, or resend it below.";
  if (code === "invalid_credentials" || /invalid login credentials/i.test(message)) return "That email and password do not match. Check them and try again, or tap “Forgot password?”.";
  if (code === "user_already_exists" || code === "email_exists" || /already registered/i.test(message)) return "There is already an account with this email. Log in instead.";
  if (code === "over_email_send_rate_limit" || /email rate limit|for security purposes/i.test(message)) return "We can't send another email just yet. Please wait a while, then try again.";
  if (code === "over_request_rate_limit" || /rate limit|too many requests/i.test(message)) return "Too many attempts. Please wait a few minutes and try again.";
  if (code === "email_address_invalid" || /email.*invalid|validate email/i.test(message)) return "Check your email address and try again.";
  if (/failed to fetch|network|load failed/i.test(message)) return "We could not connect. Check your internet connection and try again.";
  return "Something went wrong. Please try again in a few minutes.";
}
