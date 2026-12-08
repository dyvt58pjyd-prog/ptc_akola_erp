"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction, type CurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { parseCsv } from "@/lib/csv";
import { field } from "@/lib/form";
import { parseDate } from "@/lib/format";

/**
 * Bulk import from a spreadsheet.
 *
 * One paste, one validation pass, one write. Everything is checked before a
 * single row is created, so a malformed line in the middle of a roster cannot
 * leave half a batch behind. Duplicate keys are refused rather than merged: an
 * import should never silently overwrite a record edited in the portal.
 */

type Kind = "trainees" | "items" | "budget";

const HEADERS: Record<Kind, string[]> = {
  trainees: ["chestNo", "fullName", "dateOfBirth", "gender", "mobile", "district", "unit", "education", "batch"],
  items: ["code", "name", "category", "unit", "minQty"],
  budget: ["code", "name", "allocated"],
};

function headerIndex(header: string[]) {
  const map = new Map<string, number>();
  header.forEach((name, index) => map.set(name.trim().toLowerCase(), index));
  return map;
}

async function importTrainees(rows: string[][], user: CurrentUser) {
  const map = headerIndex(rows[0]);
  const required = ["chestno", "fullname", "batch"];
  const missing = required.filter((key) => !map.has(key));
  if (missing.length) return { error: `The file is missing these columns: ${missing.join(", ")}.` };

  const batches = await prisma.batch.findMany({ select: { id: true, code: true, number: true, name: true } });
  const batchByKey = new Map<string, { id: string; code: string }>();
  for (const batch of batches) {
    batchByKey.set(batch.code.toLowerCase(), batch);
    if (batch.number) batchByKey.set(batch.number.toLowerCase(), batch);
    batchByKey.set(batch.name.toLowerCase(), batch);
  }

  const problems: string[] = [];
  const prepared: {
    chestNo: string;
    fullName: string;
    dateOfBirth: Date | null;
    gender: string | null;
    mobile: string | null;
    district: string | null;
    unit: string | null;
    education: string | null;
    batchId: string;
  }[] = [];

  const existing = await prisma.trainee.findMany({
    select: { chestNo: true, batchId: true, admissionNo: true, mobile: true },
  });
  const seen = new Set(existing.map((row) => `${row.batchId}:${row.chestNo}`));
  const mobiles = new Set(existing.map((row) => row.mobile).filter(Boolean) as string[]);

  rows.slice(1).forEach((cells, index) => {
    const line = index + 2;
    const value = (key: string) => (map.has(key) ? (cells[map.get(key)!] ?? "").trim() : "");
    const chestNo = value("chestno").replace(/^0+(?=\d)/, "");
    const fullName = value("fullname").toUpperCase();
    const batchKey = value("batch").toLowerCase();
    const batch = batchByKey.get(batchKey);

    if (!/^\d{1,4}$/.test(chestNo)) problems.push(`Line ${line}: chest number must be numeric.`);
    if (fullName.length < 3) problems.push(`Line ${line}: full name is required.`);
    if (!batch) problems.push(`Line ${line}: batch "${value("batch")}" was not found.`);
    if (!batch) return;

    const key = `${batch.id}:${chestNo}`;
    if (seen.has(key)) problems.push(`Line ${line}: chest ${chestNo} already exists in ${batch.code}.`);
    seen.add(key);

    const mobile = value("mobile").replace(/\D/g, "") || null;
    if (mobile && mobiles.has(mobile)) problems.push(`Line ${line}: mobile ${mobile} is already on another record.`);
    if (mobile) mobiles.add(mobile);

    const dateOfBirth = parseDate(value("dateofbirth"));
    if (value("dateofbirth") && !dateOfBirth) problems.push(`Line ${line}: date of birth must be yyyy-mm-dd.`);

    prepared.push({
      chestNo,
      fullName,
      dateOfBirth,
      gender: ["MALE", "FEMALE", "TRANSGENDER"].includes(value("gender").toUpperCase())
        ? value("gender").toUpperCase()
        : null,
      mobile,
      district: value("district") || null,
      unit: value("unit") || null,
      education: value("education") || null,
      batchId: batch.id,
    });
  });

  if (problems.length) {
    return { error: `Nothing was imported. ${problems.length} problem(s): ${problems.slice(0, 6).join(" ")}${problems.length > 6 ? " …" : ""}` };
  }

  // Admission numbers continue the centre's own series.
  const year = new Date().getFullYear();
  const prefix = `PTC/AKL/${year}/`;
  const used = await prisma.trainee.findMany({ where: { admissionNo: { startsWith: prefix } }, select: { admissionNo: true } });
  let serial = used.reduce((max, row) => {
    const part = Number(row.admissionNo.split("/").pop());
    return Number.isFinite(part) && part > max ? part : max;
  }, 0);

  for (const row of prepared) {
    serial += 1;
    await prisma.trainee.create({
      data: {
        admissionNo: `${prefix}${String(serial).padStart(4, "0")}`,
        chestNo: row.chestNo,
        fullName: row.fullName,
        dateOfBirth: row.dateOfBirth,
        gender: row.gender,
        mobile: row.mobile,
        district: row.district,
        unit: row.unit,
        education: row.education,
        joiningDate: new Date(),
        status: "IN_TRAINING",
        batchId: row.batchId,
      },
    });
  }

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "trainee.create",
    action: "IMPORT",
    entityType: "Trainee",
    summary: `${user.fullName} imported ${prepared.length} cadet record(s) from a spreadsheet`,
    after: { count: prepared.length },
  });

  revalidatePath("/trainees");
  revalidatePath("/batches");
  return { success: true, message: `${prepared.length} cadet record(s) imported. Sign-ins are not created by an import — use the cadet record to issue them.` };
}

async function importItems(rows: string[][], user: CurrentUser) {
  const map = headerIndex(rows[0]);
  if (!map.has("code") || !map.has("name")) return { error: "The file needs at least the code and name columns." };

  const existing = new Set((await prisma.item.findMany({ select: { code: true } })).map((row) => row.code.toLowerCase()));
  const problems: string[] = [];
  const prepared: { code: string; name: string; category: string; unit: string; minQty: number }[] = [];

  rows.slice(1).forEach((cells, index) => {
    const line = index + 2;
    const value = (key: string) => (map.has(key) ? (cells[map.get(key)!] ?? "").trim() : "");
    const code = value("code").toUpperCase();
    const name = value("name");
    if (!code) problems.push(`Line ${line}: code is required.`);
    if (!name) problems.push(`Line ${line}: name is required.`);
    if (code && existing.has(code.toLowerCase())) problems.push(`Line ${line}: item ${code} already exists.`);
    existing.add(code.toLowerCase());
    prepared.push({
      code,
      name,
      category: value("category").toUpperCase() || "GENERAL",
      unit: value("unit").toUpperCase() || "NOS",
      minQty: Number(value("minqty")) || 0,
    });
  });

  if (problems.length) {
    return { error: `Nothing was imported. ${problems.length} problem(s): ${problems.slice(0, 6).join(" ")}` };
  }

  await prisma.item.createMany({ data: prepared });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "stores.manage",
    action: "IMPORT",
    entityType: "Item",
    summary: `${user.fullName} imported ${prepared.length} store item(s)`,
  });
  revalidatePath("/stores");
  return { success: true, message: `${prepared.length} item(s) imported.` };
}

async function importBudget(rows: string[][], user: CurrentUser) {
  const map = headerIndex(rows[0]);
  if (!map.has("code") || !map.has("name")) return { error: "The file needs at least the code and name columns." };

  const existing = new Set((await prisma.budgetHead.findMany({ select: { code: true } })).map((row) => row.code.toLowerCase()));
  const problems: string[] = [];
  const prepared: { code: string; name: string; allocatedPaise: number }[] = [];

  rows.slice(1).forEach((cells, index) => {
    const line = index + 2;
    const value = (key: string) => (map.has(key) ? (cells[map.get(key)!] ?? "").trim() : "");
    const code = value("code").toUpperCase();
    const name = value("name");
    if (!code) problems.push(`Line ${line}: code is required.`);
    if (!name) problems.push(`Line ${line}: name is required.`);
    if (code && existing.has(code.toLowerCase())) problems.push(`Line ${line}: budget head ${code} already exists.`);
    existing.add(code.toLowerCase());
    const allocated = Number(value("allocated").replace(/[^\d.-]/g, ""));
    if (!Number.isFinite(allocated) || allocated < 0) problems.push(`Line ${line}: allocated amount is not a number.`);
    prepared.push({ code, name, allocatedPaise: Math.round(allocated * 100) });
  });

  if (problems.length) {
    return { error: `Nothing was imported. ${problems.length} problem(s): ${problems.slice(0, 6).join(" ")}` };
  }

  await prisma.budgetHead.createMany({ data: prepared });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "finance.manage",
    action: "IMPORT",
    entityType: "BudgetHead",
    summary: `${user.fullName} imported ${prepared.length} budget head(s)`,
  });
  revalidatePath("/finance");
  return { success: true, message: `${prepared.length} budget head(s) imported.` };
}

export async function importSpreadsheet(formData: FormData) {
  const kind = field(formData, "kind") as Kind;
  if (!HEADERS[kind]) return { error: "Choose what you are importing." };

  const permission = kind === "trainees" ? "trainee.create" : kind === "items" ? "stores.manage" : "finance.manage";
  const { user, error } = await guardAction(permission);
  if (error || !user) return { error: error ?? "Not permitted." };

  let text = field(formData, "csv").trim();
  const file = formData.get("file");
  if ((!text || text.length === 0) && file instanceof File && file.size > 0) {
    if (file.size > 2 * 1024 * 1024) return { error: "The file must be 2 MB or smaller." };
    text = (await file.text()).trim();
  }
  if (!text) return { error: "Paste the rows, or choose a CSV file." };

  const rows = parseCsv(text);
  if (rows.length < 2) return { error: "The file needs a header row and at least one data row." };

  const header = rows[0].map((name) => name.trim().toLowerCase());
  const unknown = header.filter((name) => name && !HEADERS[kind].includes(name.toLowerCase()));
  if (unknown.length) {
    return {
      error: `Unrecognised column(s): ${unknown.join(", ")}. Expected: ${HEADERS[kind].join(", ")}.`,
    };
  }

  if (kind === "trainees") return importTrainees(rows, user);
  if (kind === "items") return importItems(rows, user);
  return importBudget(rows, user);
}

