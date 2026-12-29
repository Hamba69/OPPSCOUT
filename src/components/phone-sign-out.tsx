/** Signing out on phones, where the bottom bar has no room for it. Wider screens have it in the sidebar. */
export function PhoneSignOut({ className }: { className: string }): React.JSX.Element {
  return <form action="/auth/logout" method="post" className="md:hidden">
    <button type="submit" className={className}>Sign out</button>
  </form>;
}
