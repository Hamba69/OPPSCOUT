"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Logo } from "@/components/logo";

import { Icon, type IconName } from "@/components/custom-icon";
export { Icon, type IconName } from "@/components/custom-icon";

/** `short` is the label under the icon in the narrow phone sidebar, for names too long to fit there. */
export type SideLink = { label: string; short?: string; href: string; icon: IconName; match?: string[] };
export type SideGroup = { title?: string; ariaLabel?: string; links: SideLink[] };

function isActive(pathname: string, link: SideLink): boolean {
  const paths = [link.href, ...(link.match ?? [])];
  // "/dashboard" is Postings: it covers editing a posting, but not the other publisher pages below it.
  if (link.href === "/dashboard") return pathname === "/dashboard" || /^\/dashboard\/[^/]+\/edit$/.test(pathname);
  return paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Sidebar used by every signed-in area. On phones it is a slim bar of icons on the left ("rail") or a strip on top. */
export function AppSidebar({ label, home, badge, groups, signOut = true, phone = "strip", footer }: {
  label: string; home: string; badge?: { text: string; dark?: boolean }; groups: SideGroup[];
  signOut?: boolean; phone?: "strip" | "rail"; footer?: React.ReactNode;
}): React.JSX.Element {
  const pathname = usePathname();
  return <aside className={`app-sidebar ${phone === "rail" ? "app-sidebar-rail" : "app-sidebar-scroll"}`}>
    <Link href={home} className="app-brand" aria-label="OppScout home"><Logo size={32} />oppscout</Link>
    {badge && <span className={`app-badge ${badge.dark ? "app-badge-dark" : ""}`}>{badge.text}</span>}
    {groups.map((group, index) => <div key={group.title ?? index} className="contents">
      {group.title && <p className={`app-group ${index === 0 ? "!mt-0" : ""}`} aria-hidden="true">{group.title}</p>}
      <nav aria-label={group.ariaLabel ?? (group.title ? `${group.title.charAt(0)}${group.title.slice(1).toLowerCase()}` : label)} className="flex flex-col gap-0.5">
        {group.links.map((link) => <Link key={link.href} href={link.href} prefetch aria-current={isActive(pathname, link) ? "page" : undefined} aria-label={link.label} className="side-link">
          <Icon name={link.icon} /><span className="side-label" data-short={link.short ?? link.label}>{link.label}</span>
        </Link>)}
        {signOut && index === groups.length - 1 && <form action="/auth/logout" method="post" className="contents">
          <button type="submit" className="side-link"><Icon name="signOut" /><span className="side-label" data-short="Sign out">Sign out</span></button>
        </form>}
      </nav>
    </div>)}
    {footer}
  </aside>;
}

/** Glass container with a sidebar on the left and the page on the right. */
export function AppFrame({ sidebar, children, tone }: { sidebar: React.ReactNode; children: React.ReactNode; tone?: "publisher" | "seeker" }): React.JSX.Element {
  return <div className={`app-frame ${tone ? `tone-${tone}` : ""}`}>
    <div className="app-frame-inner">
      {sidebar}
      <div className="app-frame-main">{children}</div>
    </div>
  </div>;
}

export const SEEKER_PATHS = ["/feed", "/saved", "/opportunities", "/opportunity", "/profile", "/settings", "/feedback"];

const seekerGroups: SideGroup[] = [
  { title: "DISCOVER", links: [
    { label: "Matches", href: "/feed", icon: "matches", match: ["/opportunity"] },
    { label: "Saved", href: "/saved", icon: "saved" },
    { label: "Opportunities", short: "Browse", href: "/opportunities", icon: "opportunities" },
  ] },
  { title: "ACCOUNT", links: [
    { label: "My profile", short: "Profile", href: "/profile", icon: "profile", match: ["/settings"] },
    { label: "Feedback", href: "/feedback", icon: "feedback" },
  ] },
];

/**
 * The signed-in layout: every menu option is always on show in the sidebar, which narrows to icons with short
 * labels on phones. The seeker app and the publisher area both use it, each with their own links.
 */
export function SidebarFrame({ label, home, groups, children, tone, badge }: { label: string; home: string; groups: SideGroup[]; children: React.ReactNode; tone?: "publisher" | "seeker"; badge?: { text: string; dark?: boolean } }): React.JSX.Element {
  return <AppFrame tone={tone} sidebar={<AppSidebar label={label} home={home} badge={badge} groups={groups} phone="rail" />}>{children}</AppFrame>;
}

/** Wraps seeker pages in the sidebar; every other page renders as it is. */
export function SeekerFrame({ children }: { children: React.ReactNode }): React.JSX.Element {
  const pathname = usePathname();
  const seeker = SEEKER_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (!seeker) return <>{children}</>;
  return <SidebarFrame label="Main navigation" home="/feed" groups={seekerGroups} tone="seeker">{children}</SidebarFrame>;
}
