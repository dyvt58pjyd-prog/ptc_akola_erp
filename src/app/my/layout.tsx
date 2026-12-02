import RealtimeSync from "@/components/RealtimeSync";

export const dynamic = "force-dynamic";

/** The cadet's own pages also stay in step with the office's decisions. */
export default function TraineeLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RealtimeSync />
      {children}
    </>
  );
}
