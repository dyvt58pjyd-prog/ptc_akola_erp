import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import PrintButton from "@/components/PrintButton";
import { PrintFooter, PrintLetterhead } from "@/components/PrintDoc";
import { formatDate, formatDateTime } from "@/lib/format";
import { gatePassState, gatePassStateLabel, gatePassWindow } from "@/lib/gatepass";
import { getLocale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function TraineeDossierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePermission("trainee.read");
  const locale = await getLocale();

  const trainee = await prisma.trainee.findUnique({
    where: { id },
    include: {
      batch: { select: { code: true, number: true, name: true, startDate: true, endDate: true } },
      squad: { select: { name: true } },
      attendance: { orderBy: [{ date: "desc" }, { session: "asc" }] },
      leaves: { orderBy: { createdAt: "desc" } },
      gatePasses: { orderBy: { issuedAt: "desc" } },
      marks: {
        include: { assessment: { select: { title: true, kind: true, date: true, maxMarks: true, passMarks: true } } },
        orderBy: { assessment: { date: "desc" } },
      },
      fitnessRecords: { orderBy: { recordedAt: "desc" } },
      allocations: {
        include: { bed: { include: { room: { include: { block: { select: { name: true } } } } } } },
        orderBy: { allocatedAt: "desc" },
      },
    },
  });
  if (!trainee) notFound();

  // Clinical and disciplinary records appear only for accounts allowed to read them.
  const [medical, cases, issues, audits] = await Promise.all([
    can(user, "medical.read")
      ? prisma.medicalRecord.findMany({ where: { traineeId: trainee.id }, orderBy: { examinedAt: "desc" } })
      : Promise.resolve([]),
    can(user, "discipline.read")
      ? prisma.disciplinaryCase.findMany({ where: { traineeId: trainee.id }, orderBy: { openedAt: "desc" } })
      : Promise.resolve([]),
    prisma.stockEntry.findMany({
      where: {
        type: "OUT",
        OR: [
          { issuedToName: { contains: trainee.fullName } },
          { issuedToName: { contains: trainee.admissionNo } },
        ],
      },
      include: { item: { select: { name: true, unit: true } } },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.auditLog.findMany({
      where: { OR: [{ entityId: trainee.id }, { summary: { contains: trainee.admissionNo } }] },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
  ]);

  const sessions = trainee.attendance.length;
  const present = trainee.attendance.filter((record) => record.status === "PRESENT" || record.status === "OD").length;
  const absent = trainee.attendance.filter((record) => record.status === "ABSENT").length;
  const onLeave = trainee.attendance.filter((record) => record.status === "LEAVE").length;
  const rate = sessions > 0 ? Math.round((present / sessions) * 100) : 0;

  const scored = trainee.marks.filter((mark) => !mark.absent && mark.marks !== null);
  const average =
    scored.length > 0
      ? Math.round(
          (scored.reduce((total, mark) => total + (mark.marks ?? 0) / mark.assessment.maxMarks, 0) / scored.length) * 100
        )
      : null;

  const batchLabel = trainee.batch
    ? `${trainee.batch.number ? `Batch ${trainee.batch.number} · ` : ""}${trainee.batch.code} — ${trainee.batch.name}`
    : "No batch allocated";

  return (
    <div>
      <div className="print-bar no-print">
        <Link href={`/trainees/${trainee.id}`} className="btn btn-outline btn-sm">
          <ArrowLeft size={13} /> Cadet profile
        </Link>
        <PrintButton label="Print full record" />
      </div>

      <article className="print-sheet dossier">
        <PrintLetterhead
          title="Cadet record"
          reference={trainee.admissionNo}
          subtitle="Complete service, training and movement record — Police Training Centre, Akola"
        />

        <div className="dossier-identity">
          {trainee.photoUrl ? (
            <Image
              src={trainee.photoUrl}
              alt={`Photograph of ${trainee.fullName}`}
              width={96}
              height={120}
              className="print-photo"
              unoptimized
            />
          ) : (
            <div className="print-photo empty">No photograph on record</div>
          )}
          <div>
            <h2 className="dossier-name">{trainee.fullName}</h2>
            <p className="dossier-sub">
              Chest {trainee.chestNo} · {batchLabel}
              {trainee.squad ? ` · Squad ${trainee.squad.name}` : ""}
            </p>
            <dl className="print-dl dossier-dl">
              <div>
                <dt>Admission no.</dt>
                <dd>{trainee.admissionNo}</dd>
              </div>
              <div>
                <dt>Chest no.</dt>
                <dd>{trainee.chestNo}</dd>
              </div>
              <div>
                <dt>Date of birth</dt>
                <dd>{formatDate(trainee.dateOfBirth)}</dd>
              </div>
              <div>
                <dt>Gender</dt>
                <dd>{trainee.gender ?? "—"}</dd>
              </div>
              <div>
                <dt>Blood group</dt>
                <dd>{trainee.bloodGroup ?? "—"}</dd>
              </div>
              <div>
                <dt>Mobile</dt>
                <dd>{trainee.mobile ?? "—"}</dd>
              </div>
              <div>
                <dt>Home district</dt>
                <dd>{trainee.district ?? "—"}</dd>
              </div>
              <div>
                <dt>Unit</dt>
                <dd>{trainee.unit ?? "—"}</dd>
              </div>
              <div>
                <dt>Education</dt>
                <dd>{trainee.education ?? "—"}</dd>
              </div>
              <div>
                <dt>Joining date</dt>
                <dd>{formatDate(trainee.joiningDate)}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{trainee.status.replace("_", " ")}</dd>
              </div>
              <div>
                <dt>Batch period</dt>
                <dd>{trainee.batch ? `${formatDate(trainee.batch.startDate)} – ${formatDate(trainee.batch.endDate)}` : "—"}</dd>
              </div>
            </dl>
          </div>
        </div>

        <section className="dossier-section">
          <h3 className="dossier-title">Attendance summary / उपस्थिती सारांश</h3>
          <div className="dossier-summary">
            <div>
              <strong>{sessions}</strong>
              <span>sessions recorded</span>
            </div>
            <div>
              <strong>{present}</strong>
              <span>present / on duty</span>
            </div>
            <div>
              <strong>{absent}</strong>
              <span>absent</span>
            </div>
            <div>
              <strong>{onLeave}</strong>
              <span>on leave</span>
            </div>
            <div>
              <strong>{rate}%</strong>
              <span>attendance</span>
            </div>
            <div>
              <strong>{average !== null ? `${average}%` : "—"}</strong>
              <span>average marks</span>
            </div>
          </div>
        </section>

        <section className="dossier-section long">
          <h3 className="dossier-title">Attendance register / हजेरी नोंदवही</h3>
          {trainee.attendance.length === 0 ? (
            <p className="small muted">No attendance has been recorded.</p>
          ) : (
            <table className="data compact">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Session</th>
                  <th>Status</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {trainee.attendance.map((record) => (
                  <tr key={record.id}>
                    <td className="nowrap">{formatDate(record.date)}</td>
                    <td>{record.session}</td>
                    <td>{record.status}</td>
                    <td>{record.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="dossier-section long">
          <h3 className="dossier-title">Leave record / रजा</h3>
          {trainee.leaves.length === 0 ? (
            <p className="small muted">No leave application on record.</p>
          ) : (
            <table className="data compact">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Period</th>
                  <th>Days</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Decided by</th>
                </tr>
              </thead>
              <tbody>
                {trainee.leaves.map((leave) => (
                  <tr key={leave.id}>
                    <td>{leave.leaveType}</td>
                    <td className="nowrap">
                      {formatDate(leave.fromDate)} – {formatDate(leave.toDate)}
                    </td>
                    <td>{leave.days}</td>
                    <td>{leave.reason}</td>
                    <td>{leave.status}</td>
                    <td>
                      {leave.decidedByName ?? "—"}
                      {leave.decidedAt && <span className="cell-sub">{formatDate(leave.decidedAt)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="dossier-section long">
          <h3 className="dossier-title">Gate passes / गेट पास</h3>
          {trainee.gatePasses.length === 0 ? (
            <p className="small muted">No gate pass has been issued.</p>
          ) : (
            <table className="data compact">
              <thead>
                <tr>
                  <th>Pass no.</th>
                  <th>Valid window</th>
                  <th>Destination</th>
                  <th>Purpose</th>
                  <th>Issued by</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {trainee.gatePasses.map((pass) => (
                  <tr key={pass.id}>
                    <td className="nowrap">{pass.passNo}</td>
                    <td className="nowrap">{gatePassWindow(pass.fromAt, pass.toAt)}</td>
                    <td>{pass.destination}</td>
                    <td>{pass.purpose}</td>
                    <td>
                      {pass.issuedByName}
                      <span className="cell-sub">{formatDate(pass.issuedAt)}</span>
                    </td>
                    <td>{gatePassStateLabel(locale, gatePassState(pass))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="dossier-section long">
          <h3 className="dossier-title">Examination results / परीक्षा निकाल</h3>
          {trainee.marks.length === 0 ? (
            <p className="small muted">No marks have been recorded.</p>
          ) : (
            <table className="data compact">
              <thead>
                <tr>
                  <th>Assessment</th>
                  <th>Kind</th>
                  <th>Date</th>
                  <th>Marks</th>
                  <th>Maximum</th>
                  <th>Percentage</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {trainee.marks.map((mark) => {
                  const percent =
                    mark.marks !== null ? Math.round((mark.marks / mark.assessment.maxMarks) * 100) : null;
                  const passed = mark.marks !== null && mark.marks >= mark.assessment.passMarks;
                  return (
                    <tr key={mark.id}>
                      <td>{mark.assessment.title}</td>
                      <td>{mark.assessment.kind}</td>
                      <td className="nowrap">{formatDate(mark.assessment.date)}</td>
                      <td>{mark.absent ? "AB" : (mark.marks ?? "—")}</td>
                      <td>{mark.assessment.maxMarks}</td>
                      <td>{percent !== null ? `${percent}%` : "—"}</td>
                      <td>{mark.absent ? "Absent" : passed ? "Pass" : mark.marks === null ? "Not entered" : "Fail"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className="dossier-section long">
          <h3 className="dossier-title">Fitness assessments / शारीरिक क्षमता</h3>
          {trainee.fitnessRecords.length === 0 ? (
            <p className="small muted">No fitness assessment on record.</p>
          ) : (
            <table className="data compact">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Height (cm)</th>
                  <th>Weight (kg)</th>
                  <th>Run</th>
                  <th>Push-ups</th>
                  <th>Sit-ups</th>
                  <th>Verdict</th>
                  <th>Recorded by</th>
                </tr>
              </thead>
              <tbody>
                {trainee.fitnessRecords.map((record) => (
                  <tr key={record.id}>
                    <td className="nowrap">{formatDate(record.recordedAt)}</td>
                    <td>{record.heightCm ?? "—"}</td>
                    <td>{record.weightKg ?? "—"}</td>
                    <td>{record.runSeconds !== null ? `${record.runSeconds}s` : "—"}</td>
                    <td>{record.pushUps ?? "—"}</td>
                    <td>{record.sitUps ?? "—"}</td>
                    <td>{record.verdict}</td>
                    <td>{record.recordedByName ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {can(user, "medical.read") && (
          <section className="dossier-section long">
            <h3 className="dossier-title">Medical record / वैद्यकीय अभिलेख (confidential)</h3>
            {medical.length === 0 ? (
              <p className="small muted">No medical entry on record.</p>
            ) : (
              <table className="data compact">
                <thead>
                  <tr>
                    <th>Examined</th>
                    <th>Category</th>
                    <th>Fitness</th>
                    <th>Notes</th>
                    <th>Officer</th>
                  </tr>
                </thead>
                <tbody>
                  {medical.map((record) => (
                    <tr key={record.id}>
                      <td className="nowrap">{formatDate(record.examinedAt)}</td>
                      <td>{record.category}</td>
                      <td>{record.fitness}</td>
                      <td>{record.notes ?? "—"}</td>
                      <td>{record.officerName ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {can(user, "discipline.read") && (
          <section className="dossier-section long">
            <h3 className="dossier-title">Disciplinary record / शिस्त (restricted)</h3>
            {cases.length === 0 ? (
              <p className="small muted">No disciplinary case on record.</p>
            ) : (
              <table className="data compact">
                <thead>
                  <tr>
                    <th>Case no.</th>
                    <th>Opened</th>
                    <th>Category</th>
                    <th>Description</th>
                    <th>Status</th>
                    <th>Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {cases.map((record) => (
                    <tr key={record.id}>
                      <td className="nowrap">{record.caseNo}</td>
                      <td className="nowrap">{formatDate(record.openedAt)}</td>
                      <td>{record.category}</td>
                      <td>{record.description}</td>
                      <td>{record.status}</td>
                      <td>{record.outcome ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        <section className="dossier-section">
          <h3 className="dossier-title">Accommodation / निवास</h3>
          {trainee.allocations.length === 0 ? (
            <p className="small muted">No hostel bed has been allocated.</p>
          ) : (
            <table className="data compact">
              <thead>
                <tr>
                  <th>Block</th>
                  <th>Room</th>
                  <th>Bed</th>
                  <th>Allocated</th>
                  <th>Vacated</th>
                </tr>
              </thead>
              <tbody>
                {trainee.allocations.map((allocation) => (
                  <tr key={allocation.id}>
                    <td>{allocation.bed.room.block.name}</td>
                    <td>{allocation.bed.room.roomNumber}</td>
                    <td>{allocation.bed.bedNumber}</td>
                    <td className="nowrap">{formatDate(allocation.allocatedAt)}</td>
                    <td className="nowrap">{allocation.vacatedAt ? formatDate(allocation.vacatedAt) : "Occupied"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="dossier-section long">
          <h3 className="dossier-title">Stores issued / भांडार</h3>
          {issues.length === 0 ? (
            <p className="small muted">No store issue is recorded against this cadet.</p>
          ) : (
            <table className="data compact">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Item</th>
                  <th>Quantity</th>
                  <th>Reference</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((entry) => (
                  <tr key={entry.id}>
                    <td className="nowrap">{formatDate(entry.createdAt)}</td>
                    <td>{entry.item.name}</td>
                    <td>
                      {entry.quantity} {entry.item.unit}
                    </td>
                    <td>{entry.reference ?? "—"}</td>
                    <td>{entry.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="dossier-section long">
          <h3 className="dossier-title">Record history / नोंदी</h3>
          {audits.length === 0 ? (
            <p className="small muted">No administrative action is recorded against this cadet.</p>
          ) : (
            <table className="data compact">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Summary</th>
                </tr>
              </thead>
              <tbody>
                {audits.map((entry) => (
                  <tr key={entry.id}>
                    <td className="nowrap">{formatDateTime(entry.createdAt)}</td>
                    <td>{entry.actorName ?? "system"}</td>
                    <td>{entry.action}</td>
                    <td>{entry.summary ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <PrintFooter
          left={`Generated ${formatDateTime(new Date())} by ${user.fullName}`}
          right={`PTC Akola · Cadet record · ${trainee.admissionNo}`}
        />
      </article>
    </div>
  );
}
