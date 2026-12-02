import { prisma } from "@/lib/prisma";
import { requireTrainee } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MyAttendancePage() {
  const { trainee } = await requireTrainee();

  const records = await prisma.attendanceRecord.findMany({
    where: { traineeId: trainee.id },
    orderBy: [{ date: "desc" }, { session: "asc" }],
    take: 120,
  });

  const sessions = records.length;
  const present = records.filter((record) => record.status === "PRESENT" || record.status === "OD").length;
  const absent = records.filter((record) => record.status === "ABSENT").length;
  const leave = records.filter((record) => record.status === "LEAVE").length;
  const rate = sessions > 0 ? Math.round((present / sessions) * 100) : 0;

  return (
    <div>
      <PageHeader
        kicker={`Chest no. ${trainee.chestNo} · ${trainee.admissionNo}`}
        title="My attendance"
        description="Your own register, session by session. Corrections are made by the instructors through the office; nothing here can be edited from this portal."
      />

      <div className="stat-grid">
        <Stat label="Attendance" value={`${rate}%`} hint={`${present} of ${sessions} sessions`} tone={rate >= 85 ? "good" : rate >= 60 ? "warn" : "bad"} />
        <Stat label="Present" value={present} hint="Including on duty" tone="good" />
        <Stat label="Absent" value={absent} hint="Marked absent" tone={absent > 0 ? "bad" : "good"} />
        <Stat label="On leave" value={leave} hint="Approved leave" />
      </div>

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Session record</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Date</th>
                <th>Session</th>
                <th>Status</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <EmptyRow colSpan={4} message="No attendance has been recorded for you yet." />
              ) : (
                records.map((record) => (
                  <tr key={record.id}>
                    <td className="nowrap">{formatDate(record.date)}</td>
                    <td>{record.session}</td>
                    <td>
                      <span
                        className={
                          record.status === "PRESENT" || record.status === "OD"
                            ? "badge badge-green"
                            : record.status === "ABSENT"
                              ? "badge badge-red"
                              : "badge badge-gold"
                        }
                      >
                        {record.status}
                      </span>
                    </td>
                    <td className="small muted">{record.note ?? "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
