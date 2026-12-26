/**
 * Every account has a home side: the side it was set up as, saved at sign-up as user_metadata.homeSide. A plain sign-in
 * opens it, unless someone who signed up to post has since filled in a seeker profile (see getPageHomePath).
 */
export type HomeSide = "seeker" | "publisher";

/** Signing up from a publisher link (for example "Post an opportunity") makes a publisher account. */
export function homeSideForSignup(signupPath: string): HomeSide {
  return signupPath.startsWith("/dashboard") ? "publisher" : "seeker";
}
