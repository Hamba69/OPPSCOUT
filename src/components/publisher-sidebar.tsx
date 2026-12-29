"use client";

import { SidebarFrame, type SideGroup } from "@/components/app-shell";

/**
 * The publisher menu, in the same shape as the seeker menu: a sidebar that becomes a bar at the
 * bottom of phones. Switching to finding opportunities lives on the publisher profile page, not here. It wears the
 * publisher tone: a navy sidebar and navy main buttons, the same navy as the publishers band on the landing page.
 */
const publisherGroups: SideGroup[] = [
  { title: "PUBLISH", links: [
    { label: "Post an opportunity", short: "Post", href: "/dashboard/new", icon: "plus" },
    { label: "Postings", href: "/dashboard", icon: "opportunities", line: "briefcase" },
  ] },
  { title: "ACCOUNT", links: [
    { label: "Profile", href: "/dashboard/profile", icon: "profile", line: "person" },
  ] },
];

export function PublisherFrame({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <SidebarFrame label="Publisher navigation" home="/dashboard" groups={publisherGroups} tone="publisher" badge={{ text: "PUBLISHER" }}>{children}</SidebarFrame>;
}
