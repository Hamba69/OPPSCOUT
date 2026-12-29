"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";

import { Logo } from "@/components/logo";
import { useMenuCount } from "@/components/menu-badge";

import { Icon, type IconName } from "@/components/custom-icon";
export { Icon, type IconName } from "@/components/custom-icon";

/** `short` and `line` are the label and the simple line icon used in the bar at the bottom of phones. */
export type SideLink = { label: string; short?: string; href: string; icon: IconName; line?: IconName; match?: string[] };
export type SideGroup = { title?: string; ariaLabel?: string; links: SideLink[] };

function isActive(pathname: string, link: SideLink): boolean {
  const paths = [link.href, ...(link.match ?? [])];
  // "/dashboard" is Postings: it covers editing a posting, but not the other publisher pages below it.
  if (link.href === "/dashboard") return pathname === "/dashboard" || /^\/dashboard\/[^/]+\/edit$/.test(pathname);
  return paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** What a menu number means, by the option it sits on. */
const COUNT_LABEL: Record<string, (count: number) => string> = {
  "/saved": (count) => `${count} closing this week`,
  "/dashboard": (count) => `${count} ${count === 1 ? "needs" : "need"} changes`,
};

/**
 * The highlight behind the current page: one glow that glides to the option just tapped. Until it has been placed
 * (or without JavaScript) the option keeps its own plain highlight.
 */
function useGlow(pathname: string): { sidebar: React.RefObject<HTMLElement | null>; glow: React.RefObject<HTMLSpanElement | null> } {
  const sidebar = useRef<HTMLElement>(null);
  const glow = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const place = (): void => {
      const link = sidebar.current?.querySelector<HTMLElement>('.side-link[aria-current="page"]');
      if (!sidebar.current || !glow.current) return;
      if (!link) { delete sidebar.current.dataset.glow; return; }
      Object.assign(glow.current.style, { width: `${link.offsetWidth}px`, height: `${link.offsetHeight}px`, transform: `translate(${link.offsetLeft}px, ${link.offsetTop}px)` });
      // The first placement must not slide in from the corner: only later ones are animated.
      void glow.current.offsetWidth;
      sidebar.current.dataset.glow = "";
    };
    place();
    if (typeof ResizeObserver === "undefined" || !sidebar.current) return;
    const observer = new ResizeObserver(place);
    observer.observe(sidebar.current);
    return () => observer.disconnect();
  }, [pathname]);
  return { sidebar, glow };
}

/** Sidebar used by every signed-in area. On phones it becomes a bar at the bottom ("bar") or a strip on top. Signing out is on the profile page there. */
export function AppSidebar({ label, home, badge, groups, signOut = true, phone = "strip", footer, counts = {}, activePath }: {
  label: string; home: string; badge?: { text: string; dark?: boolean }; groups: SideGroup[];
  signOut?: boolean; phone?: "strip" | "bar"; footer?: React.ReactNode;
  /** Numbers to show on menu options, by address. */
  counts?: Record<string, number>;
  /** The menu address to highlight, when it differs from the page's own address. */
  activePath?: string;
}): React.JSX.Element {
  const ownPath = usePathname();
  const pathname = activePath ?? ownPath;
  const { sidebar, glow } = useGlow(pathname);
  return <aside ref={sidebar} className={`app-sidebar ${phone === "bar" ? "app-sidebar-rail" : "app-sidebar-scroll"}`}>
    {phone === "bar" && <span ref={glow} className="side-glow" aria-hidden="true" />}
    <Link href={home} className="app-brand" aria-label="OppScout home"><Logo size={32} />oppscout</Link>
    {badge && <span className={`app-badge ${badge.dark ? "app-badge-dark" : ""}`}>{badge.text}</span>}
    {groups.map((group, index) => <div key={group.title ?? index} className="contents">
      {group.title && <p className={`app-group ${index === 0 ? "!mt-0" : ""}`} aria-hidden="true">{group.title}</p>}
      <nav aria-label={group.ariaLabel ?? (group.title ? `${group.title.charAt(0)}${group.title.slice(1).toLowerCase()}` : label)} className="flex flex-col gap-0.5">
        {group.links.map((link) => {
          const count = counts[link.href] ?? 0;
          return <Link key={link.href} href={link.href} prefetch aria-current={isActive(pathname, link) ? "page" : undefined} aria-label={count ? `${link.label}, ${COUNT_LABEL[link.href]?.(count) ?? count}` : link.label} className="side-link">
            <Icon name={link.icon} className="side-art" />{phone === "bar" && <Icon name={link.line ?? link.icon} size={22} className="side-line" />}<span className="side-label" data-short={link.short ?? link.label}>{link.label}</span>
            {count > 0 && <span className="side-count" aria-hidden="true">{count > 9 ? "9+" : count}</span>}
          </Link>;
        })}
        {signOut && index === groups.length - 1 && <form action="/auth/logout" method="post" className="side-signout">
          <button type="submit" className="side-link"><Icon name="signOut" /><span className="side-label" data-short="Sign out">Sign out</span></button>
        </form>}
      </nav>
    </div>)}
    {footer}
  </aside>;
}

/** Glass container with a sidebar on the left and the page on the right. */
export function AppFrame({ sidebar, children, tone, phoneHeader }: { sidebar: React.ReactNode; children: React.ReactNode; tone?: "publisher" | "seeker"; phoneHeader?: React.ReactNode }): React.JSX.Element {
  return <div className={`app-frame ${tone ? `tone-${tone}` : ""}`}>
    {phoneHeader}
    <div className="app-frame-inner">
      {sidebar}
      <div className="app-frame-main">{children}</div>
    </div>
  </div>;
}

export const SEEKER_PATHS = ["/feed", "/saved", "/opportunities", "/opportunity", "/profile", "/settings", "/feedback"];

const seekerGroups: SideGroup[] = [
  { title: "DISCOVER", links: [
    { label: "Matches", href: "/feed", icon: "matches", line: "star" },
    { label: "Saved", href: "/saved", icon: "saved", line: "bookmark" },
    { label: "Opportunities", short: "Browse", href: "/opportunities", icon: "opportunities", line: "find" },
  ] },
  { title: "ACCOUNT", links: [
    { label: "My profile", short: "Profile", href: "/profile", icon: "profile", line: "person", match: ["/settings"] },
    { label: "Feedback", href: "/feedback", icon: "feedback", line: "chat" },
  ] },
];

const LIST_SECTIONS = ["/feed", "/saved", "/opportunities"];
const isWithin = (pathname: string, path: string): boolean => pathname === path || pathname.startsWith(`${path}/`);

/**
 * The menu option to highlight. A single opportunity has no option of its own, so it keeps the list it was opened
 * from (Matches, Saved or Opportunities); opened directly from a link, it belongs to Opportunities.
 */
export function seekerMenuPath(pathname: string, lastList: string | null): string {
  return isWithin(pathname, "/opportunity") ? lastList ?? "/opportunities" : pathname;
}

/**
 * The signed-in layout: every menu option is always on show, in the sidebar or, on phones, in a bar at the bottom
 * with the logo at the top of the page. The seeker app and the publisher area both use it, each with their own links.
 */
export function SidebarFrame({ label, home, groups, children, tone, badge, activePath }: { label: string; home: string; groups: SideGroup[]; children: React.ReactNode; tone: "publisher" | "seeker"; badge?: { text: string; dark?: boolean }; activePath?: string }): React.JSX.Element {
  const count = useMenuCount(tone);
  return <AppFrame tone={tone} phoneHeader={<div className="phone-brand"><Link href={home} aria-label="OppScout home"><Logo size={30} />oppscout</Link>{badge && <span className="app-badge">{badge.text}</span>}</div>} sidebar={<AppSidebar label={label} home={home} badge={badge} groups={groups} phone="bar" activePath={activePath} counts={{ [tone === "seeker" ? "/saved" : "/dashboard"]: count }} />}>{children}</AppFrame>;
}

/** Wraps seeker pages in the sidebar; every other page renders as it is. */
export function SeekerFrame({ children }: { children: React.ReactNode }): React.JSX.Element {
  const pathname = usePathname();
  // Remember the last list visited, so an opportunity opened from it keeps that option highlighted.
  const list = LIST_SECTIONS.find((path) => isWithin(pathname, path)) ?? null;
  const [lastList, setLastList] = useState<string | null>(list);
  if (list && list !== lastList) setLastList(list);
  const seeker = SEEKER_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (!seeker) return <>{children}</>;
  return <SidebarFrame label="Main navigation" home="/feed" groups={seekerGroups} tone="seeker" activePath={seekerMenuPath(pathname, lastList)}>{children}</SidebarFrame>;
}
