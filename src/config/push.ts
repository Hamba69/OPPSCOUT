/**
 * Web push (phone and desktop notifications) uses a VAPID key pair. The public key is sent to browsers when
 * they subscribe, so it is a NEXT_PUBLIC_ variable; the private key signs every push and stays on the server.
 * Generate a pair once with `npm run push:keys` and set the same values in Vercel and the GitHub Actions secrets.
 */
export interface VapidDetails {
  subject: string;
  publicKey: string;
  privateKey: string;
}

export function vapidPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;
}

export function vapidDetails(): VapidDetails | null {
  const publicKey = vapidPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  // Push services contact this address if something goes wrong with our pushes. Safari rejects localhost subjects.
  const fallbackEmail = process.env.OPPSCOUT_EMAIL_FROM?.match(/[^<\s]+@[^>\s]+/)?.[0];
  const subject = process.env.VAPID_SUBJECT?.trim() || (fallbackEmail ? `mailto:${fallbackEmail}` : "https://oppscout-delta.vercel.app");
  return { subject, publicKey, privateKey };
}
