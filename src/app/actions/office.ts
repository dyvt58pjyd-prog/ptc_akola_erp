"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { istToday, parseDate } from "@/lib/format";

/** Rupee input → integer paise. */
function toPaise(value: string): number {
  const rupees = Number(value);
  if (!Number.isFinite(rupees) || rupees <= 0) return 0;
  return Math.round(rupees * 100);
}

/* ------------------------------------------------------------- registers */

export async function addRegisterEntry(formData: FormData) {
  const { user, error } = await guardAction("document.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const direction = field(formData, "direction").toUpperCase();
  const number = field(formData, "number").toUpperCase();
  const entryDate = parseDate(field(formData, "entryDate")) ?? istToday();
  const party = field(formData, "party");
  const subject = field(formData, "subject");
  const fileRef = field(formData, "fileRef") || null;
  const remarks = field(formData, "remarks") || null;

  if (!["INWARD", "OUTWARD"].includes(direction)) return { error: "Select inward or outward." };
  if (!/^[A-Z0-9/-]{4,40}$/.test(number)) {
    return { error: "Register number must be 4–40 characters (letters, numbers, / or -)." };
  }
  if (party.length < 2) return { error: "From / to is required." };
  if (subject.length < 4) return { error: "Subject is required." };
  if (await prisma.registerEntry.findUnique({ where: { number } })) {
    return { error: `Register number ${number} already exists.` };
  }

  const entry = await prisma.registerEntry.create({
    data: { direction, number, entryDate, party, subject, fileRef, remarks, createdBy: user.fullName },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "document.manage",
    action: `${direction}_ENTRY`,
    entityType: "RegisterEntry",
    entityId: entry.id,
    summary: `${direction} ${number} — ${subject} (${party})`,
    after: { direction, number, party, subject },
  });

  revalidatePath("/documents");
  return { success: true, message: `${direction.toLowerCase()} entry ${number} registered.` };
}

/* ---------------------------------------------------------------- finance */

export async function addBudgetHead(formData: FormData) {
  const { user, error } = await guardAction("finance.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const code = field(formData, "code").toUpperCase();
  const name = field(formData, "name");
  const allocatedPaise = toPaise(field(formData, "allocated"));

  if (!/^[A-Z0-9-]{2,20}$/.test(code)) return { error: "Budget code must be 2–20 characters." };
  if (name.length < 3) return { error: "Budget head name is required." };
  if (allocatedPaise <= 0) return { error: "Enter an allocation greater than zero." };
  if (await prisma.budgetHead.findUnique({ where: { code } })) return { error: "That budget code already exists." };

  const head = await prisma.budgetHead.create({ data: { code, name, allocatedPaise } });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "finance.manage",
    action: "CREATE",
    entityType: "BudgetHead",
    entityId: head.id,
    summary: `Created budget head ${code} — ${name} with ₹${(allocatedPaise / 100).toLocaleString("en-IN")}`,
  });

  revalidatePath("/finance");
  return { success: true, message: `Budget head ${name} created.` };
}

export async function addExpense(formData: FormData) {
  const { user, error } = await guardAction("finance.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const headId = field(formData, "headId");
  const expenseDate = parseDate(field(formData, "expenseDate")) ?? istToday();
  const amountPaise = toPaise(field(formData, "amount"));
  const vendor = field(formData, "vendor");
  const description = field(formData, "description");

  if (!headId) return { error: "Select a budget head." };
  if (amountPaise <= 0) return { error: "Enter an amount greater than zero." };
  if (vendor.length < 2) return { error: "Vendor name is required." };
  if (description.length < 5) return { error: "Describe the expenditure." };

  const head = await prisma.budgetHead.findUnique({ where: { id: headId }, include: { expenses: true } });
  if (!head) return { error: "Budget head not found." };

  const committed = head.expenses
    .filter((expense) => expense.status !== "REJECTED")
    .reduce((total, expense) => total + expense.amountPaise, 0);

  const expense = await prisma.expense.create({
    data: { headId, expenseDate, amountPaise, vendor, description, createdBy: user.fullName },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "finance.manage",
    action: "CREATE",
    entityType: "Expense",
    entityId: expense.id,
    summary: `Recorded ₹${(amountPaise / 100).toLocaleString("en-IN")} to ${vendor} under ${head.code}`,
    after: { amountPaise, vendor, headId },
  });

  revalidatePath("/finance");
  const overBudget = committed + amountPaise > head.allocatedPaise;
  return {
    success: true,
    message: overBudget
      ? `Expense recorded. Note: this takes ${head.code} past its allocation — it needs Principal approval.`
      : "Expense recorded and awaiting approval.",
  };
}

export async function decideExpense(formData: FormData) {
  const { user, error } = await guardAction("finance.approve");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const decision = field(formData, "decision").toUpperCase();

  if (!["APPROVED", "REJECTED", "PAID"].includes(decision)) return { error: "Invalid decision." };

  const expense = await prisma.expense.findUnique({
    where: { id },
    include: { head: { select: { code: true } } },
  });
  if (!expense) return { error: "Expense not found." };
  if (expense.status === decision) return { error: "The expense already has that status." };
  if (decision === "PAID" && expense.status !== "APPROVED") {
    return { error: "Only approved expenditure can be marked paid." };
  }

  await prisma.expense.update({
    where: { id },
    data: { status: decision, approvedByName: user.fullName, approvedAt: new Date() },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "finance.approve",
    action: decision,
    entityType: "Expense",
    entityId: id,
    summary: `${decision} ₹${(expense.amountPaise / 100).toLocaleString("en-IN")} (${expense.head.code}) — ${expense.vendor}`,
    before: { status: expense.status },
    after: { status: decision },
  });

  revalidatePath("/finance");
  return { success: true, message: `Expense ${decision.toLowerCase()}.` };
}

/* --------------------------------------------------------------- vehicles */

export async function addVehicle(formData: FormData) {
  const { user, error } = await guardAction("vehicle.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const registration = field(formData, "registration").toUpperCase();
  const kind = field(formData, "kind").toUpperCase() || "JEEP";
  const model = field(formData, "model") || null;
  const driverName = field(formData, "driverName") || null;
  const driverLicence = field(formData, "driverLicence") || null;
  const insuranceExpiry = parseDate(field(formData, "insuranceExpiry"));
  const fitnessExpiry = parseDate(field(formData, "fitnessExpiry"));
  const odometer = Number(field(formData, "odometer")) || 0;

  if (!/^[A-Z]{2}-\d{2}-[A-Z]{1,2}-\d{4}$/.test(registration)) {
    return { error: "Registration must look like MH-30-G-1234." };
  }
  if (odometer < 0) return { error: "Odometer cannot be negative." };
  if (await prisma.vehicle.findUnique({ where: { registration } })) {
    return { error: "That vehicle is already registered." };
  }

  const vehicle = await prisma.vehicle.create({
    data: { registration, kind, model, driverName, driverLicence, insuranceExpiry, fitnessExpiry, odometer },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "vehicle.manage",
    action: "CREATE",
    entityType: "Vehicle",
    entityId: vehicle.id,
    summary: `Registered vehicle ${registration} (${kind})`,
    after: { registration, kind, odometer },
  });

  revalidatePath("/vehicles");
  return { success: true, message: `Vehicle ${registration} registered.` };
}

export async function addFuelLog(formData: FormData) {
  const { user, error } = await guardAction("vehicle.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const vehicleId = field(formData, "vehicleId");
  const filledAt = parseDate(field(formData, "filledAt")) ?? istToday();
  const litres = Number(field(formData, "litres"));
  const amountPaise = toPaise(field(formData, "amount"));
  const odometer = Number(field(formData, "odometer"));

  if (!vehicleId) return { error: "Select a vehicle." };
  if (!Number.isFinite(litres) || litres <= 0) return { error: "Litres must be greater than zero." };
  if (amountPaise <= 0) return { error: "Enter the fuel amount." };
  if (!Number.isFinite(odometer) || odometer <= 0) return { error: "Enter the odometer reading." };

  const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle) return { error: "Vehicle not found." };
  if (odometer < vehicle.odometer) {
    return { error: `Odometer cannot be lower than the recorded ${vehicle.odometer} km.` };
  }

  await prisma.$transaction([
    prisma.fuelLog.create({ data: { vehicleId, filledAt, litres, amountPaise, odometer } }),
    prisma.vehicle.update({ where: { id: vehicleId }, data: { odometer } }),
  ]);

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "vehicle.manage",
    action: "FUEL_ENTRY",
    entityType: "Vehicle",
    entityId: vehicleId,
    summary: `${litres} L for ${vehicle.registration} at odometer ${odometer} km (₹${(amountPaise / 100).toLocaleString("en-IN")})`,
  });

  revalidatePath("/vehicles");
  return { success: true, message: "Fuel entry recorded." };
}

/* ------------------------------------------------------------------- mess */

export async function upsertMessMenu(formData: FormData) {
  const { user, error } = await guardAction("mess.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const menuDate = parseDate(field(formData, "menuDate"));
  const meal = field(formData, "meal").toUpperCase();
  const items = field(formData, "items");
  const headcount = Number(field(formData, "headcount")) || 0;

  if (!menuDate) return { error: "Select the menu date." };
  if (!["BREAKFAST", "LUNCH", "DINNER"].includes(meal)) return { error: "Select a meal." };
  if (items.length < 5) return { error: "List the items served." };
  if (headcount < 0 || headcount > 2000) return { error: "Headcount looks unrealistic." };

  await prisma.messMenu.upsert({
    where: { menuDate_meal: { menuDate, meal } },
    update: { items, headcount },
    create: { menuDate, meal, items, headcount },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "mess.manage",
    action: "MENU_SAVED",
    entityType: "MessMenu",
    entityId: `${menuDate.toISOString().slice(0, 10)}:${meal}`,
    summary: `${meal} menu for ${menuDate.toISOString().slice(0, 10)} saved (${headcount} covers)`,
  });

  revalidatePath("/mess");
  return { success: true, message: `${meal} menu saved.` };
}
