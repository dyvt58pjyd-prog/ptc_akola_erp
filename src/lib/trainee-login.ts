import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

/**
 * Cadet sign-in accounts.
 *
 * The username is the batch number and the chest number the recruit wears on
 * parade — batch 70, chest 1 is `70-1` — and the first password is the mobile
 * number given on the enrolment form. The account holds the SELF-scoped Trainee
 * role, so the session can never reach the administration registers.
 *
 * The account is created when the public enrolment form is submitted (see
 * `submitEnrollment`), before admission, and linked to the trainee record when
 * the office admits the applicant.
 */

export const TRAINEE_ROLE = "TRAINEE";

type BatchRef = { code: string; number?: string | null } | null | undefined;

/** The number the centre calls the batch by, e.g. "70". */
export function batchNumber(batch: BatchRef): string | null {
  if (!batch) return null;
  if (batch.number && batch.number.trim()) return batch.number.trim();
  const groups = batch.code.match(/\d+/g);
  if (groups && groups.length) return groups[groups.length - 1];
  return batch.code.trim() || null;
}

export function traineeUsername(batch: BatchRef, chestNo: string): string {
  return `${batchNumber(batch) ?? "batch"}-${chestNo.trim()}`.toLowerCase();
}

/** The cadet's mobile number, with the old printed password as a fallback. */
export function traineeInitialPassword(mobile: string | null | undefined, chestNo: string): string {
  const digits = (mobile ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : `Chest@${chestNo}`;
}

export type TraineeLogin = {
  username: string;
  password: string | null;
  created: boolean;
  active: boolean;
};

/** Creates or repairs the sign-in for a trainee record. Safe to call twice. */
export async function ensureTraineeLogin(traineeId: string): Promise<TraineeLogin | null> {
  const trainee = await prisma.trainee.findUnique({
    where: { id: traineeId },
    select: {
      id: true,
      admissionNo: true,
      chestNo: true,
      fullName: true,
      mobile: true,
      userId: true,
      batch: { select: { code: true, number: true } },
    },
  });
  if (!trainee) return null;

  const role = await prisma.role.findUnique({ where: { code: TRAINEE_ROLE } });
  if (!role) throw new Error("The Trainee role is missing. Re-seed the permission catalogue.");

  const wanted = traineeUsername(trainee.batch, trainee.chestNo);
  const password = traineeInitialPassword(trainee.mobile, trainee.chestNo);

  let user = trainee.userId
    ? await prisma.user.findUnique({ where: { id: trainee.userId } })
    : await prisma.user.findUnique({ where: { username: wanted } });

  const created = !user;
  if (!user) {
    user = await prisma.user.create({
      data: {
        username: wanted,
        fullName: trainee.fullName,
        passwordHash: await bcrypt.hash(password, 10),
      },
    });
  } else if (user.username !== wanted) {
    // The batch may have been allotted after the form was submitted, so move the
    // name to the batch-chest form unless another account already holds it.
    const taken = await prisma.user.findUnique({ where: { username: wanted }, select: { id: true } });
    if (!taken) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { username: wanted, fullName: trainee.fullName },
      });
    }
  }

  if (trainee.userId !== user.id) {
    const linked = await prisma.trainee.findFirst({ where: { userId: user.id }, select: { id: true } });
    if (linked && linked.id !== trainee.id) {
      throw new Error(`The sign-in ${user.username} is already linked to another trainee.`);
    }
    await prisma.trainee.update({ where: { id: trainee.id }, data: { userId: user.id } });
  }

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    update: { scope: "SELF", departmentId: null },
    create: { userId: user.id, roleId: role.id, scope: "SELF" },
  });

  return {
    username: user.username,
    password: created ? password : null,
    created,
    active: user.isActive,
  };
}

/** Puts the password back to the mobile number given at enrolment. */
export async function resetTraineePassword(traineeId: string): Promise<TraineeLogin | null> {
  const trainee = await prisma.trainee.findUnique({
    where: { id: traineeId },
    select: { id: true, chestNo: true, mobile: true, userId: true },
  });
  if (!trainee) return null;

  const login = await ensureTraineeLogin(traineeId);
  if (!login) return null;

  const user = await prisma.user.findUnique({ where: { username: login.username } });
  if (!user) return null;

  const password = traineeInitialPassword(trainee.mobile, trainee.chestNo);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(password, 10), isActive: true },
  });

  return { username: login.username, password, created: false, active: true };
}
