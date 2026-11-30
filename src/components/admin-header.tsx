import Link from "next/link";
import { PageTitle } from "@/components/page-title";

/** Admin page header: the shared back button and title, a one-line subtitle and optional controls on the right. */
export function AdminHeader({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }): React.JSX.Element {
  return <header><PageTitle title={title} backHref="/admin/kpis" description={subtitle}>{children}</PageTitle></header>;
}

/** Chip links that keep the other query parameters; the current option is shown as selected. */
export function ChipLinks({ label, options, current, href }: { label: string; options: ReadonlyArray<readonly [string, string]>; current: string; href: (value: string) => string }): React.JSX.Element {
  return <nav aria-label={label} className="flex flex-wrap gap-1.5">
    {options.map(([value, text]) => <Link key={value} href={href(value)} className="chip chip-soft" aria-current={current === value ? "page" : undefined}>{text}</Link>)}
  </nav>;
}
