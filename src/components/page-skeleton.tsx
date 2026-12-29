import styles from "@/components/page-skeleton.module.css";

/**
 * Loading state shown while a page streams in. The glass panel fills the whole content area of the frame
 * (not a small card in the middle), with the glowing orb at its centre, so the app never looks empty.
 * It is a normal block (not position: fixed): a fixed overlay would be trapped by the frame's
 * backdrop-filter, which makes it the containing block for fixed elements.
 * The one exception is the seeker app's very first screen: until someone moves to another page it covers the whole
 * screen, menu included, with the OppScout name under the orb (see .page[data-section="matches"] in the styles).
 */
export function PageSkeleton({ section }: { section: "matches" | "provider" | "admin" }): React.JSX.Element {
  return (
    <main className={styles.page} aria-busy="true" data-section={section}>
      <div className={styles.card}>
        <div className={styles.orbWrap} aria-hidden="true">
          <span className={styles.glow} />
          <span className={styles.ripple} />
          <span className={`${styles.ripple} ${styles.rippleLate}`} />
          <span className={styles.orb} />
        </div>
        <p className={styles.name} aria-hidden="true">oppscout</p>
        <p className={styles.caption} aria-hidden="true">Getting things ready…</p>
        <div className={styles.track} aria-hidden="true"><div className={styles.bar} /></div>
        <p className={styles.screenReaderStatus} role="status">Loading OppScout</p>
      </div>
    </main>
  );
}
