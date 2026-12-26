import { BackButton } from "@/components/back-button";

/**
 * The app's page title: a back button, then the heading, the same everywhere ("Today's matches" is the model).
 * The first page of an area has nowhere to go back to: pass `showBack={false}` for the heading alone.
 * An optional line of guidance sits underneath, and optional controls (admin filters) sit on the right.
 */
export function PageTitle({ title, backHref = "/feed", backLabel = "Back", showBack = true, description, children }: {
  title: string; backHref?: string; backLabel?: string; showBack?: boolean; description?: React.ReactNode; children?: React.ReactNode;
}): React.JSX.Element {
  return <div className="page-title-row flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
    <div className="min-w-0">
      <div className="flex items-center gap-3">
        {showBack && <BackButton fallbackHref={backHref} label={backLabel} />}
        <h1 className="!m-0 min-w-0 !text-left !text-[1.375rem] !font-extrabold !leading-tight text-ink">{title}</h1>
      </div>
      {description && <p className="mt-2 max-w-[44rem] text-[13px] leading-6 text-navy">{description}</p>}
    </div>
    {children}
  </div>;
}
