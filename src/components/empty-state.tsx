import Link from "next/link";

export function EmptyState({ title, description, href, action, background = "butter" }: {
  title: string; description: string; href: string; action: string; background?: "butter" | "white";
}): React.JSX.Element {
  return <section className={`surface ${background === "white" ? "!bg-white/85" : ""} py-10 text-center`}>
    <div className="flex justify-center"><span className="empty-orb" aria-hidden="true"><span className="orb-halo" /><span className="orb absolute inset-0" /></span></div>
    <h2 className="mt-4 text-xl font-extrabold text-ink">{title}</h2>
    <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-navy">{description}</p>
    <Link href={href} className="button mt-6">{action}</Link>
  </section>;
}
