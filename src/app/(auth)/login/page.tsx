import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOptionalAuth } from "@/lib/auth";
import { AuthForm } from "@/components/auth-form";
import { loginReason } from "@/lib/login-reason";

export const metadata: Metadata = { title: "Log in" };

export const dynamic = "force-dynamic";

interface LoginPageProps { searchParams: Promise<{ next?: string; error?: string; mode?: string }> }

export default async function LoginPage({ searchParams }: LoginPageProps): Promise<React.JSX.Element> {
  const { next: requested, error, mode } = await searchParams;
  const auth = await getOptionalAuth();
  const safeRequested = requested?.startsWith("/") && !requested.startsWith("//") && !requested.includes("\\") ? requested : null;
  // Signing in goes back to the page that asked for it, or else to "/", which sends seekers home and
  // publishers to their postings. Signing up goes to the profile to fill in.
  const nextPath = safeRequested ?? "/";
  const signupPath = safeRequested ?? "/profile";
  if (auth) redirect(nextPath);

  return (
    <main className="relative min-h-[100dvh] overflow-hidden">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col px-4 pb-10 pt-8 sm:px-6">
        {error === "callback" && (
          <p
            className="mb-6 rounded-2xl border border-coral bg-coral/15 p-3 text-sm font-bold text-ink"
            role="alert"
          >
            Your email link is invalid or has expired. To reset your password, enter your email below
            and choose “Forgot password?”.
          </p>
        )}

        <div className="flex flex-1 flex-col justify-center">
          <AuthForm nextPath={nextPath} signupPath={signupPath} initialMode={mode === "signup" ? "signup" : "signin"} reason={loginReason(nextPath, Boolean(requested))} />
        </div>
      </div>
    </main>
  );
}
