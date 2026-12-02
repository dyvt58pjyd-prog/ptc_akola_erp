import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser, can } from "@/lib/auth";
import PrintButton from "@/components/PrintButton";
import { PrintFooter, PrintLetterhead } from "@/components/PrintDoc";
import { formatDateTime } from "@/lib/format";
import { gatePassState, gatePassStateLabel, gatePassWindow } from "@/lib/gatepass";
import { getLocale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function GatePassSheet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const locale = await getLocale();

  const pass = await prisma.gatePass.findUnique({
    where: { id },
    include: {
      trainee: {
        select: {
          id: true,
          fullName: true,
          admissionNo: true,
          chestNo: true,
          mobile: true,
          unit: true,
          district: true,
          photoUrl: true,
          batch: { select: { code: true, number: true } },
          squad: { select: { name: true } },
        },
      },
    },
  });
  if (!pass) notFound();

  const own = await prisma.trainee.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (!can(user, "outpass.read") && own?.id !== pass.traineeId) notFound();

  const state = gatePassState(pass);
  const staffView = can(user, "outpass.read");
  const backHref = staffView ? "/outpasses" : "/my/outpasses";
  const backLabel = staffView ? "Gate pass register" : "My gate passes";
  const batchLabel = pass.trainee.batch
    ? pass.trainee.batch.number
      ? `Batch ${pass.trainee.batch.number}`
      : pass.trainee.batch.code
    : "—";

  return (
    <div>
      <div className="print-bar no-print">
        <Link href={backHref} className="btn btn-outline btn-sm">
          <ArrowLeft size={13} /> {backLabel}
        </Link>
        <PrintButton label="Print gate pass" />
      </div>

      <article className="print-sheet">
        <PrintLetterhead
          title="Gate pass"
          reference={pass.passNo}
          subtitle={`Valid until ${formatDateTime(pass.toAt)} · expires automatically at the return time`}
        />

        <div className="print-pass-body">
          {pass.trainee.photoUrl ? (
            <Image
              src={pass.trainee.photoUrl}
              alt={`Photograph of ${pass.trainee.fullName}`}
              width={104}
              height={132}
              className="print-photo"
              unoptimized
            />
          ) : (
            <div className="print-photo empty">No photograph on record</div>
          )}

          <dl className="print-dl">
            <div>
              <dt>Pass number</dt>
              <dd>{pass.passNo}</dd>
            </div>
            <div>
              <dt>Chest no.</dt>
              <dd>{pass.trainee.chestNo}</dd>
            </div>
            <div>
              <dt>Name</dt>
              <dd>{pass.trainee.fullName}</dd>
            </div>
            <div>
              <dt>Admission no.</dt>
              <dd>{pass.trainee.admissionNo}</dd>
            </div>
            <div>
              <dt>Batch</dt>
              <dd>{batchLabel}</dd>
            </div>
            <div>
              <dt>Squad</dt>
              <dd>{pass.trainee.squad?.name ?? "—"}</dd>
            </div>
            <div>
              <dt>Mobile</dt>
              <dd>{pass.trainee.mobile ?? "—"}</dd>
            </div>
            <div>
              <dt>Unit / district</dt>
              <dd>{pass.trainee.unit ?? pass.trainee.district ?? "—"}</dd>
            </div>
            <div>
              <dt>Destination</dt>
              <dd>{pass.destination}</dd>
            </div>
            <div>
              <dt>Valid from</dt>
              <dd>{formatDateTime(pass.fromAt)}</dd>
            </div>
            <div>
              <dt>Return by</dt>
              <dd>{formatDateTime(pass.toAt)}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{gatePassStateLabel(locale, state)}</dd>
            </div>
          </dl>
        </div>

        <div className="print-block">
          <h3>Purpose</h3>
          <p>{pass.purpose}</p>
        </div>

        {pass.remarks && (
          <div className="print-block">
            <h3>Remarks</h3>
            <p>{pass.remarks}</p>
          </div>
        )}

        <div className="print-block">
          <h3>Validity</h3>
          <p>
            {gatePassWindow(pass.fromAt, pass.toAt)}. The pass expires at {formatDateTime(pass.toAt)} and is not valid
            afterwards. Carry your departmental identity card throughout and surrender this pass at the main gate on return.
          </p>
        </div>

        {state !== "ACTIVE" && (
          <span className="print-stamp">
            {state === "EXPIRED" ? "Expired" : "Revoked"}
          </span>
        )}

        {state === "REVOKED" && pass.revokedReason && (
          <div className="print-block">
            <h3>Revoked</h3>
            <p>
              {pass.revokedReason} — {pass.revokedByName}, {formatDateTime(pass.revokedAt)}
            </p>
          </div>
        )}

        <p className="print-note">
          This pass is not transferable and is valid only for the cadet and period named above. The holder must report to the
          main gate on return. Expired and revoked passes remain on record in the gate pass register.
        </p>

        <PrintFooter
          left={`Generated ${formatDateTime(pass.issuedAt)} by ${pass.issuedByName}`}
          right={`PTC Akola · Gate pass ${pass.passNo}`}
        />
      </article>
    </div>
  );
}
