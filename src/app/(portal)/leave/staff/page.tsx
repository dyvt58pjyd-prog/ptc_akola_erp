import LeaveRegister from "../LeaveRegister";

export const dynamic = "force-dynamic";

export default async function StaffLeavePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; type?: string; page?: string }>;
}) {
  return <LeaveRegister view="staff" params={await searchParams} />;
}
