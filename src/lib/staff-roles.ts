import { prisma } from "@/lib/prisma";
import { tierForDesignation } from "@/lib/staff-hierarchy";

/** Roles a staff account may be given, with the capability scope each works at. */
export const STAFF_ROLE_OPTIONS = [
  { code: "ADMIN_OFFICER", name: "Administrative Officer" },
  { code: "TRAINER", name: "Instructor" },
  { code: "HOSTEL_WARDEN", name: "Hostel Warden" },
  { code: "QUARTERMASTER", name: "Quartermaster" },
  { code: "MEDICAL_OFFICER", name: "Medical Officer" },
  { code: "CLERK", name: "Office Clerk" },
  { code: "VICE_PRINCIPAL", name: "Vice Principal" },
  { code: "PRINCIPAL", name: "Principal" },
  { code: "AUDITOR", name: "Auditor (read-only)" },
];

/**
 * The role suggested by a designation, so an approved account starts with the
 * duties that designation already carries. The administrative officer can change
 * it before approving.
 */
export function roleForDesignation(designation: string): string {
  const tier = tierForDesignation(designation).key;

  if (tier === "principal") return "PRINCIPAL";
  if (tier.startsWith("deputy-principal")) return "VICE_PRINCIPAL";
  if (tier === "administrative-officer") return "ADMIN_OFFICER";
  if (tier === "medical-officer") return "MEDICAL_OFFICER";
  if (tier === "quartermaster" || tier === "store-keeper") return "QUARTERMASTER";
  if (tier === "head-clerk" || tier === "clerk" || tier === "constable") return "CLERK";
  if (tier.includes("instructor") || tier === "law-director") return "TRAINER";
  // Inspectors and other supervisory posts read the administrative record.
  return "AUDITOR";
}

/** Next free `PTC-AKL-###` employee code. */
export async function nextEmployeeCode(): Promise<string> {
  const existing = await prisma.staff.findMany({ select: { employeeCode: true } });
  const used = new Set(existing.map((person) => person.employeeCode));
  for (let number = 101; number < 9999; number++) {
    const candidate = `PTC-AKL-${number}`;
    if (!used.has(candidate)) return candidate;
  }
  return `PTC-AKL-${Date.now().toString().slice(-6)}`;
}

/** Reference shown to the applicant while the administrative officer decides. */
export async function nextStaffReference(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `PTC/STF/${year}/`;
  const count = await prisma.staffRegistration.count({ where: { reference: { startsWith: prefix } } });
  return `${prefix}${String(count + 1).padStart(4, "0")}`;
}
