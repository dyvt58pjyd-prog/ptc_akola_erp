import LeaveRegister from "./LeaveRegister";

export const dynamic = "force-dynamic";

export default async function CadetLeavePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; type?: string; page?: string }>;
}) {
  return <LeaveRegister view="cadets" params={await searchParams} />;
}
