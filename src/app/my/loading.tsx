export default function TraineeLoading() {
  return (
    <div aria-busy="true" aria-live="polite" style={{ padding: "1rem" }}>
      <span className="sr-only">Loading…</span>
      <div className="skel skel-title" />
      <div className="skel skel-sub" />
      <div className="skel skel-card" style={{ height: 140, marginBottom: "0.8rem" }} />
      <div className="skel skel-block" />
    </div>
  );
}
