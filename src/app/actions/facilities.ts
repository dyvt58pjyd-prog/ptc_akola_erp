"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { stockBalance } from "@/lib/format";

function refresh(...paths: string[]) {
  for (const path of ["/dashboard", ...paths]) revalidatePath(path);
}

/* ---------------------------------------------------------------- hostel */

export async function addBlock(formData: FormData) {
  const { user, error } = await guardAction("hostel.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const name = field(formData, "name");
  const wardenName = field(formData, "wardenName") || null;
  const floors = Number(field(formData, "floors")) || 1;

  if (name.length < 2) return { error: "Block name is required." };
  if (floors < 1 || floors > 10) return { error: "Floors must be between 1 and 10." };
  if (await prisma.hostelBlock.findUnique({ where: { name } })) {
    return { error: "A block with that name already exists." };
  }

  const block = await prisma.hostelBlock.create({ data: { name, wardenName, floors } });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "hostel.manage",
    action: "CREATE",
    entityType: "HostelBlock",
    entityId: block.id,
    summary: `Created hostel block ${name}`,
  });

  refresh("/hostel");
  return { success: true, message: `Block ${name} created.` };
}

export async function addRoom(formData: FormData) {
  const { user, error } = await guardAction("hostel.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const blockId = field(formData, "blockId");
  const roomNumber = field(formData, "roomNumber").toUpperCase();
  const capacity = Number(field(formData, "capacity")) || 4;

  if (!blockId) return { error: "Select a block." };
  if (!roomNumber) return { error: "Room number is required." };
  if (capacity < 1 || capacity > 12) return { error: "Capacity must be between 1 and 12." };

  if (await prisma.hostelRoom.findUnique({ where: { blockId_roomNumber: { blockId, roomNumber } } })) {
    return { error: "That room already exists in this block." };
  }

  const room = await prisma.hostelRoom.create({
    data: {
      blockId,
      roomNumber,
      capacity,
      beds: { create: Array.from({ length: capacity }, (_, index) => ({ bedNumber: index + 1 })) },
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "hostel.manage",
    action: "CREATE",
    entityType: "HostelRoom",
    entityId: room.id,
    summary: `Created room ${roomNumber} with ${capacity} beds`,
  });

  refresh("/hostel");
  return { success: true, message: `Room ${roomNumber} added with ${capacity} beds.` };
}

export async function allocateBed(formData: FormData) {
  const { user, error } = await guardAction("hostel.allocate");
  if (error || !user) return { error: error ?? "Not permitted." };

  const bedId = field(formData, "bedId");
  const traineeId = field(formData, "traineeId");
  if (!bedId || !traineeId) return { error: "Select both a trainee and a free bed." };

  const bed = await prisma.bed.findUnique({
    where: { id: bedId },
    include: { room: { include: { block: true } } },
  });
  if (!bed) return { error: "Bed not found." };

  if (await prisma.hostelAllocation.findFirst({ where: { bedId, vacatedAt: null } })) {
    return { error: "That bed is already occupied." };
  }
  if (await prisma.hostelAllocation.findFirst({ where: { traineeId, vacatedAt: null } })) {
    return { error: "This trainee already holds a bed. Vacate it before reallocating." };
  }

  const trainee = await prisma.trainee.findUnique({ where: { id: traineeId } });
  if (!trainee) return { error: "Trainee not found." };

  const allocation = await prisma.hostelAllocation.create({ data: { bedId, traineeId } });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "hostel.allocate",
    action: "ALLOCATE",
    entityType: "HostelAllocation",
    entityId: allocation.id,
    summary: `${trainee.fullName} (${trainee.admissionNo}) → ${bed.room.block.name} / ${bed.room.roomNumber} / bed ${bed.bedNumber}`,
  });

  refresh("/hostel");
  return { success: true, message: `${trainee.fullName} allocated to ${bed.room.roomNumber}.` };
}

export async function vacateBed(formData: FormData) {
  const { user, error } = await guardAction("hostel.allocate");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const allocation = await prisma.hostelAllocation.findUnique({
    where: { id },
    include: { trainee: { select: { fullName: true } } },
  });
  if (!allocation) return { error: "Allocation not found." };
  if (allocation.vacatedAt) return { error: "This allocation is already closed." };

  await prisma.hostelAllocation.update({ where: { id }, data: { vacatedAt: new Date() } });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "hostel.allocate",
    action: "VACATE",
    entityType: "HostelAllocation",
    entityId: id,
    summary: `Vacated bed for ${allocation.trainee.fullName}`,
  });

  refresh("/hostel");
  return { success: true };
}

/* ---------------------------------------------------------------- stores */

export async function addItem(formData: FormData) {
  const { user, error } = await guardAction("stores.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const code = field(formData, "code").toUpperCase();
  const name = field(formData, "name");
  const category = field(formData, "category").toUpperCase() || "GENERAL";
  const unit = field(formData, "unit").toUpperCase() || "NOS";
  const minQty = Math.max(0, Number(field(formData, "minQty")) || 0);
  const openingQty = Math.max(0, Number(field(formData, "openingQty")) || 0);

  if (!/^[A-Z0-9-]{3,24}$/.test(code)) return { error: "Item code must be 3–24 characters (A–Z, 0–9, -)." };
  if (name.length < 3) return { error: "Item name is required." };
  if (await prisma.item.findUnique({ where: { code } })) return { error: `Item code ${code} already exists.` };

  const item = await prisma.item.create({
    data: {
      code,
      name,
      category,
      unit,
      minQty,
      entries:
        openingQty > 0
          ? {
              create: {
                type: "IN",
                quantity: openingQty,
                reference: "OPENING",
                note: "Opening balance",
                createdBy: user.fullName,
              },
            }
          : undefined,
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "stores.manage",
    action: "CREATE",
    entityType: "Item",
    entityId: item.id,
    summary: `Created item ${code} — ${name} (opening ${openingQty} ${unit})`,
  });

  refresh("/stores");
  return { success: true, message: `${name} added to the stock register.` };
}

export async function addStockEntry(formData: FormData) {
  const permission = field(formData, "type") === "OUT" ? "stores.issue" : "stores.manage";
  const { user, error } = await guardAction(permission);
  if (error || !user) return { error: error ?? "Not permitted." };

  const itemId = field(formData, "itemId");
  const type = field(formData, "type");
  const quantity = Number(field(formData, "quantity"));
  const reference = field(formData, "reference") || null;
  const issuedToType = field(formData, "issuedToType") || null;
  const issuedToName = field(formData, "issuedToName") || null;
  const note = field(formData, "note") || null;

  if (!["IN", "OUT", "ADJUST"].includes(type)) return { error: "Invalid movement type." };
  if (!itemId) return { error: "Select an item." };
  if (!Number.isFinite(quantity) || quantity <= 0) return { error: "Quantity must be greater than zero." };

  const item = await prisma.item.findUnique({ where: { id: itemId }, include: { entries: true } });
  if (!item) return { error: "Item not found." };

  const balance = stockBalance(item.entries);
  if (type === "OUT" && quantity > balance) {
    return { error: `Only ${balance} ${item.unit} in stock; cannot issue ${quantity}.` };
  }
  if (type === "OUT" && issuedToType && !issuedToName) {
    return { error: "Name the person or department receiving the stock." };
  }

  const entry = await prisma.stockEntry.create({
    data: {
      itemId,
      type,
      quantity,
      reference,
      issuedToType: type === "OUT" ? issuedToType : null,
      issuedToName: type === "OUT" ? issuedToName : null,
      note,
      createdBy: user.fullName,
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: permission,
    action: `${type}_STOCK`,
    entityType: "StockEntry",
    entityId: entry.id,
    summary: `${type} ${quantity} ${item.unit} of ${item.name}${issuedToName ? ` → ${issuedToName}` : ""}`,
    after: { itemId, type, quantity, issuedToType, issuedToName },
  });

  refresh("/stores");
  return { success: true, message: `${type} entry posted for ${item.name}.` };
}
