"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field, isPhone } from "@/lib/form";
import { normalizePhone, sendSms } from "@/lib/sms";

const MAX_LENGTH = 480;
const MAX_RECIPIENTS = 300;

type Recipient = { phone: string; who: string; traineeId: string | null; category: string };

/** Sends one SMS and writes the attempt to the outbox, whether it worked or not. */
async function deliver(
  recipient: Recipient,
  body: string,
  actor: { id: string; fullName: string }
) {
  const result = await sendSms(recipient.phone, body);

  await prisma.smsMessage.create({
    data: {
      to: normalizePhone(recipient.phone) ?? recipient.phone,
      recipient: recipient.who,
      traineeId: recipient.traineeId,
      category: recipient.category,
      body,
      status: result.ok ? result.status : "FAILED",
      providerId: result.providerId ?? null,
      error: result.ok ? null : (result.error ?? "The message was refused."),
      sentById: actor.id,
      sentByName: actor.fullName,
    },
  });

  return result;
}

/** Compose and send: one trainee, a whole batch, or an ad-hoc number. */
export async function sendAlert(formData: FormData) {
  const { user, error } = await guardAction("sms.send");
  if (error || !user) return { error: error ?? "Not permitted." };

  const target = field(formData, "target") || "trainee";
  const body = field(formData, "body");

  if (body.length < 5) return { error: "Write the message (at least 5 characters)." };
  if (body.length > MAX_LENGTH) return { error: `Keep the message under ${MAX_LENGTH} characters.` };

  const recipients: Recipient[] = [];
  let skipped = 0;

  if (target === "batch") {
    const batchId = field(formData, "batchId");
    if (!batchId) return { error: "Choose a batch." };

    const trainees = await prisma.trainee.findMany({
      where: { batchId, status: "IN_TRAINING" },
      select: { id: true, fullName: true, chestNo: true, mobile: true },
      orderBy: { chestNo: "asc" },
      take: MAX_RECIPIENTS,
    });
    if (trainees.length === 0) return { error: "That batch has no trainees in training." };

    for (const trainee of trainees) {
      if (!trainee.mobile || !isPhone(trainee.mobile)) {
        skipped += 1;
        continue;
      }
      recipients.push({
        phone: trainee.mobile,
        who: `Chest ${trainee.chestNo} · ${trainee.fullName}`,
        traineeId: trainee.id,
        category: "BATCH",
      });
    }
  } else if (target === "number") {
    const phone = field(formData, "phone");
    if (!isPhone(phone)) return { error: "Enter a 10-digit mobile number." };
    recipients.push({
      phone,
      who: field(formData, "name") || "Ad-hoc recipient",
      traineeId: null,
      category: "MANUAL",
    });
  } else {
    const traineeId = field(formData, "traineeId");
    if (!traineeId) return { error: "Choose a trainee." };

    const trainee = await prisma.trainee.findUnique({
      where: { id: traineeId },
      select: { id: true, fullName: true, chestNo: true, mobile: true },
    });
    if (!trainee) return { error: "Trainee not found." };
    if (!trainee.mobile || !isPhone(trainee.mobile)) {
      return { error: `Chest ${trainee.chestNo} has no valid mobile number on record.` };
    }
    recipients.push({
      phone: trainee.mobile,
      who: `Chest ${trainee.chestNo} · ${trainee.fullName}`,
      traineeId: trainee.id,
      category: "MANUAL",
    });
  }

  if (recipients.length === 0) {
    return { error: "None of the selected trainees has a valid mobile number." };
  }

  let sent = 0;
  const failures: string[] = [];
  for (const recipient of recipients) {
    const result = await deliver(recipient, body, user);
    if (result.ok) sent += 1;
    else failures.push(`${recipient.who}: ${result.error ?? "refused"}`);
  }

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "sms.send",
    action: "SEND_SMS",
    entityType: "SmsMessage",
    summary: `SMS to ${recipients.length} recipient(s): ${sent} queued, ${failures.length} failed`,
    after: { target, characters: body.length, sent, failed: failures.length },
  });

  revalidatePath("/alerts");
  revalidatePath("/dashboard");

  if (sent === 0) {
    return { error: `No message could be queued. ${failures[0] ?? ""}`.trim() };
  }

  const summary = [
    `${sent} message${sent === 1 ? "" : "s"} queued with sent.dm`,
    skipped > 0 ? `${skipped} skipped for want of a mobile number` : null,
    failures.length > 0 ? `${failures.length} failed — ${failures[0]}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return { success: true, message: summary };
}

/** Retry an outbox row that failed (provider outage, missing key, bad number). */
export async function resendSms(formData: FormData) {
  const { user, error } = await guardAction("sms.send");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const message = await prisma.smsMessage.findUnique({ where: { id } });
  if (!message) return { error: "Message not found." };

  const result = await sendSms(message.to, message.body);

  await prisma.smsMessage.update({
    where: { id },
    data: {
      status: result.ok ? result.status : "FAILED",
      providerId: result.providerId ?? null,
      error: result.ok ? null : (result.error ?? "The message was refused."),
      sentById: user.id,
      sentByName: user.fullName,
    },
  });

  revalidatePath("/alerts");
  if (!result.ok) return { error: result.error ?? "sent.dm refused the message." };
  return { success: true, message: `Queued again to ${message.to}.` };
}
