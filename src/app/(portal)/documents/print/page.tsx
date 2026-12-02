import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import PrintButton from "@/components/PrintButton";
import { PrintFooter, PrintLetterhead, PrintSignatures } from "@/components/PrintDoc";
import { formatDate, formatDateTime, istToday } from "@/lib/format";

export const dynamic = "force-dynamic";

const MAX_ROWS = 500;

export default async function DocumentsPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ direction?: string }>;
}) {
  const user = await requirePermission("document.read");
  const { direction } = await searchParams;
  const filter = direction === "INWARD" || direction === "OUTWARD" ? direction : undefined;

  const entries = await prisma.registerEntry.findMany({
    where: filter ? { direction: filter } : {},
    orderBy: [{ entryDate: "asc" }, { number: "asc" }],
    take: MAX_ROWS,
  });

  const scope = filter ? `${filter.charAt(0)}${filter.slice(1).toLowerCase()} correspondence` : "All inward and outward correspondence";

  return (
    <div>
      <div className="print-bar no-print">
        <Link href={filter ? `/documents?direction=${filter}` : "/documents"} className="btn btn-outline btn-sm">
          <ArrowLeft size={13} /> Back to register
        </Link>
        <PrintButton label="Print register" />
      </div>

      <article className="print-sheet">
        <PrintLetterhead
          title={filter ? `${filter} register` : "Inward & outward register"}
          reference="Record room"
          subtitle={`${scope.charAt(0).toUpperCase()}${scope.slice(1)} · ${entries.length} entr${entries.length === 1 ? "y" : "ies"}`}
        />

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Sr.</th>
                <th>Register no.</th>
                <th>Date</th>
                <th>Direction</th>
                <th>From / to</th>
                <th>Subject</th>
                <th>File ref.</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="empty">
                    No correspondence registered for this selection.
                  </td>
                </tr>
              ) : (
                entries.map((entry, index) => (
                  <tr key={entry.id}>
                    <td>{index + 1}</td>
                    <td className="nowrap cell-strong">{entry.number}</td>
                    <td className="nowrap">{formatDate(entry.entryDate)}</td>
                    <td>{entry.direction}</td>
                    <td>{entry.party}</td>
                    <td>{entry.subject}</td>
                    <td>{entry.fileRef ?? "—"}</td>
                    <td>{entry.remarks ?? "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {entries.length === MAX_ROWS && (
          <p className="print-note">
            Showing the first {MAX_ROWS} entries in date order. Narrow the register with the inward or outward filter to print
            the remaining pages.
          </p>
        )}

        <PrintSignatures
          blocks={[
            { role: "Register keeper", name: user.fullName },
            { role: "Administrative Officer" },
            { role: "Principal" },
          ]}
        />

        <PrintFooter
          left={`Printed ${formatDateTime(new Date())} · ${formatDate(istToday())}`}
          right={`PTC Akola · ${filter ? `${filter} register` : "Inward & outward register"}`}
        />
      </article>
    </div>
  );
}
