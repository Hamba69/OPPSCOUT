import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/components/forgot-password-form";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage(): React.JSX.Element {
  return <main className="relative min-h-[100dvh] overflow-hidden">
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col justify-center px-4 pb-10 pt-8 sm:px-6">
      <ForgotPasswordForm />
    </div>
  </main>;
}
