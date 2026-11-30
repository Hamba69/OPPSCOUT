/**
 * Every account has a home side: the side it was set up as. Signing in always opens it, whichever side the
 * person had open when they signed out. It is saved on the account at sign-up as user_metadata.homeSide.
 */
export type HomeSide = "seeker" | "publisher";

/** Signing up from a publisher link (for example "Post an opportunity") makes a publisher account. */
export function homeSideForSignup(signupPath: string): HomeSide {
  return signupPath.startsWith("/dashboard") ? "publisher" : "seeker";
}
