/**
 * Every portal page is dynamic and reads the database, so a navigation would
 * otherwise show the previous screen until the server answers. This skeleton is
 * streamed immediately and replaced when the page arrives.
 */
export default function PortalLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="skel skel-title" />
      <div className="skel skel-sub" />
      <div className="skel-grid">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="skel skel-card" />
        ))}
      </div>
      <div className="skel skel-block" />
    </div>
  );
}
