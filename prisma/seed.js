/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Demo seed for PTC Akola ERP.
 * Idempotent: catalogue rows are upserted, demo records are only created when absent.
 *
 *   node prisma/seed.js
 */
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const catalogue = require("../src/lib/catalogue.json");

const prisma = new PrismaClient();

const FIRST = ["Vikas", "Anjali", "Sachin", "Pooja", "Rahul", "Sneha", "Amit", "Priya", "Nitin", "Kavita", "Rohit", "Manisha", "Sagar", "Rupali", "Pravin", "Shital"];
const LAST = ["Raut", "Bhosale", "Wankhede", "Patil", "Deshmukh", "Jadhav", "Shinde", "Kulkarni", "More", "Gaikwad", "Pawar", "Chavan"];
const DISTRICTS = ["Akola", "Amravati", "Buldhana", "Washim", "Yavatmal", "Nagpur", "Wardha", "Pune"];

function pick(list, index) {
  return list[index % list.length];
}

async function seedCatalogue() {
  for (const permission of catalogue.permissions) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      update: { module: permission.module, action: permission.action, label: permission.label },
      create: permission,
    });
  }

  const allPermissions = await prisma.permission.findMany();
  for (const template of catalogue.roles) {
    const role = await prisma.role.upsert({
      where: { code: template.code },
      update: { name: template.name, description: template.description, scope: template.scope },
      create: { ...template, isSystem: true, permissions: undefined },
    });
    const keys = template.permissions.includes("*")
      ? allPermissions.map((permission) => permission.key)
      : template.permissions;
    const wanted = allPermissions.filter((permission) => keys.includes(permission.key));

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    if (wanted.length) {
      await prisma.rolePermission.createMany({
        data: wanted.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
      });
    }
  }

  for (const department of catalogue.departments) {
    await prisma.department.upsert({
      where: { code: department.code },
      update: { name: department.name, nameMr: department.nameMr },
      create: department,
    });
  }
  console.log(`✓ catalogue: ${catalogue.permissions.length} permissions, ${catalogue.roles.length} roles, ${catalogue.departments.length} departments`);
}

async function seedUsers() {
  const departments = await prisma.department.findMany();
  const deptId = (code) => departments.find((department) => department.code === code)?.id ?? null;

  const accounts = [
    { username: "principal", fullName: "Shri. R. D. Patil", email: "principal@ptcakola.gov.in", password: "Principal@2026", role: "PRINCIPAL", scope: "INSTITUTION", dept: "ADMIN" },
    { username: "viceprincipal", fullName: "Smt. S. A. Kulkarni", email: "viceprincipal@ptcakola.gov.in", password: "VicePrincipal@2026", role: "VICE_PRINCIPAL", scope: "INSTITUTION", dept: "ADMIN" },
    { username: "admin", fullName: "Shri. S. M. Deshmukh", email: "admin@ptcakola.gov.in", password: "Admin@2026", role: "ADMIN_OFFICER", scope: "INSTITUTION", dept: "ADMIN" },
    { username: "trainer", fullName: "Shri. A. B. Shaikh", email: "trainer@ptcakola.gov.in", password: "Trainer@2026", role: "TRAINER", scope: "BATCH", dept: "DRILL" },
    { username: "warden", fullName: "Shri. K. S. Ingle", email: "warden@ptcakola.gov.in", password: "Warden@2026", role: "HOSTEL_WARDEN", scope: "DEPARTMENT", dept: "HOSTEL" },
    { username: "store", fullName: "Shri. N. T. Bhosale", email: "stores@ptcakola.gov.in", password: "Store@2026", role: "QUARTERMASTER", scope: "DEPARTMENT", dept: "STORES" },
    { username: "medical", fullName: "Dr. Smt. P. A. Kulkarni", email: "medical@ptcakola.gov.in", password: "Medical@2026", role: "MEDICAL_OFFICER", scope: "INSTITUTION", dept: "MEDICAL" },
    { username: "clerk", fullName: "Shri. V. G. Tayade", email: "records@ptcakola.gov.in", password: "Clerk@2026", role: "CLERK", scope: "DEPARTMENT", dept: "ADMIN" },
    { username: "auditor", fullName: "Audit Cell", email: "audit@ptcakola.gov.in", password: "Auditor@2026", role: "AUDITOR", scope: "INSTITUTION", dept: null },
  ];

  const users = {};
  for (const account of accounts) {
    const user = await prisma.user.upsert({
      where: { username: account.username },
      update: { fullName: account.fullName, email: account.email, isActive: true },
      create: {
        username: account.username,
        fullName: account.fullName,
        email: account.email,
        passwordHash: await bcrypt.hash(account.password, 10),
      },
    });
    users[account.username] = user;

    const role = await prisma.role.findUnique({ where: { code: account.role } });
    if (role) {
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        update: { scope: account.scope, departmentId: account.dept ? deptId(account.dept) : null },
        create: {
          userId: user.id,
          roleId: role.id,
          scope: account.scope,
          departmentId: account.dept ? deptId(account.dept) : null,
        },
      });
    }
  }
  console.log(`✓ ${accounts.length} demo accounts`);
  return users;
}

async function seedTraining() {
  const course = await prisma.course.upsert({
    where: { code: "RC-2026" },
    update: {},
    create: { code: "RC-2026", name: "Recruit Constable Training", weeks: 24 },
  });

  const subjects = [
    { code: "LAW-01", name: "Indian Penal Code & CrPC", kind: "LAW" },
    { code: "LAW-02", name: "Evidence Act & Special Laws", kind: "LAW" },
    { code: "DRILL-01", name: "Foot Drill & Parade", kind: "DRILL" },
    { code: "PT-01", name: "Physical Training & Endurance", kind: "PT" },
    { code: "WPN-01", name: "Weapon Handling & Range Practice", kind: "WEAPON" },
    { code: "FLD-01", name: "Field Craft & Beat Duties", kind: "FIELD" },
  ];
  for (const subject of subjects) {
    await prisma.subject.upsert({
      where: { code: subject.code },
      update: { name: subject.name, kind: subject.kind, courseId: course.id },
      create: { ...subject, courseId: course.id },
    });
  }

  const batches = [
    { code: "RC-2026-A", number: "70", name: "Recruit Constable Course, July 2026", startDate: new Date("2026-07-01T00:00:00.000Z"), endDate: new Date("2026-12-20T00:00:00.000Z"), capacity: 120, status: "ACTIVE" },
    { code: "RC-2026-B", number: "71", name: "Recruit Constable Course, November 2026", startDate: new Date("2026-11-02T00:00:00.000Z"), endDate: new Date("2027-04-25T00:00:00.000Z"), capacity: 90, status: "ACTIVE" },
  ];
  const batchRecords = {};
  for (const batch of batches) {
    batchRecords[batch.code] = await prisma.batch.upsert({
      where: { code: batch.code },
      update: { status: batch.status, number: batch.number, name: batch.name },
      create: { ...batch, courseId: course.id },
    });
  }

  for (const [code, batch] of Object.entries(batchRecords)) {
    const count = code === "RC-2026-A" ? 4 : 3;
    for (let index = 1; index <= count; index++) {
      const name = `${code.slice(-1)}-${index}`;
      await prisma.squad.upsert({
        where: { batchId_name: { batchId: batch.id, name } },
        update: {},
        create: { batchId: batch.id, name },
      });
    }
  }
  console.log("✓ course, subjects, 2 batches, 7 squads");
  return { course, batches: batchRecords };
}

async function seedTrainees(batchRecords) {
  const existing = await prisma.trainee.count();
  if (existing > 0) {
    console.log(`✓ ${existing} trainees already present`);
    return;
  }

  const plan = [
    { code: "RC-2026-A", count: 48, prefix: "PTC/AKL/2026/" },
    { code: "RC-2026-B", count: 24, prefix: "PTC/AKL/2026/" },
  ];

  let serial = 1;
  for (const { code, count, prefix } of plan) {
    const batch = batchRecords[code];
    const squads = await prisma.squad.findMany({ where: { batchId: batch.id }, orderBy: { name: "asc" } });

    for (let index = 0; index < count; index++) {
      const name = `${pick(FIRST, index * 3 + serial)} ${pick(LAST, index + serial)}`.toUpperCase();
      const squad = squads[index % squads.length];
      const admissionNo = `${prefix}${String(serial).padStart(4, "0")}`;

      await prisma.trainee.create({
        data: {
          admissionNo,
          chestNo: String(index + 1),
          fullName: name,
          dateOfBirth: new Date(Date.UTC(1998 + (index % 5), (index % 12), (index % 27) + 1)),
          gender: index % 5 === 0 ? "FEMALE" : "MALE",
          bloodGroup: pick(["A+", "B+", "O+", "AB+", "O-"], index),
          mobile: `98${String(22000000 + serial).slice(0, 8)}`,
          district: pick(DISTRICTS, index),
          unit: pick(DISTRICTS, index + 2),
          education: pick(["B.A.", "B.Com.", "B.Sc.", "12th"], index),
          joiningDate: batch.startDate,
          status: "IN_TRAINING",
          batchId: batch.id,
          squadId: squad?.id ?? null,
        },
      });
      serial++;
    }
  }
  console.log(`✓ ${serial - 1} trainees admitted`);
}

function batchNumberOf(batch) {
  if (!batch) return "0";
  if (batch.number) return batch.number;
  const groups = batch.code.match(/\d+/g);
  return groups ? groups[groups.length - 1] : batch.code;
}

async function seedTraineeLogins() {
  const role = await prisma.role.findUnique({ where: { code: "TRAINEE" } });
  if (!role) {
    console.warn("! Trainee role missing — catalogue not seeded");
    return;
  }

  // Sign-in is <batch number>-<chest number> and the first password is the
  // recruit's own mobile number. Re-running the seed also renames the old
  // admission-number logins and resets them to that rule.
  const trainees = await prisma.trainee.findMany({
    select: {
      id: true,
      admissionNo: true,
      chestNo: true,
      fullName: true,
      mobile: true,
      userId: true,
      batch: { select: { code: true, number: true } },
    },
    orderBy: { admissionNo: "asc" },
  });

  let created = 0;
  let renamed = 0;

  for (const trainee of trainees) {
    const username = `${batchNumberOf(trainee.batch)}-${trainee.chestNo}`.toLowerCase();
    const password = trainee.mobile || `Chest@${trainee.chestNo}`;

    let user = trainee.userId
      ? await prisma.user.findUnique({ where: { id: trainee.userId } })
      : await prisma.user.findUnique({ where: { username } });

    if (!user) {
      user = await prisma.user.create({
        data: {
          username,
          fullName: trainee.fullName,
          passwordHash: await bcrypt.hash(password, 10),
        },
      });
      created++;
    } else {
      const wanted = user.username !== username ? await prisma.user.findUnique({ where: { username } }) : null;
      const rename = Boolean(user.username !== username && !wanted);
      await prisma.user.update({
        where: { id: user.id },
        data: {
          fullName: trainee.fullName,
          passwordHash: await bcrypt.hash(password, 10),
          ...(rename ? { username } : {}),
        },
      });
      if (rename) {
        renamed++;
        user = { ...user, username };
      }
    }

    await prisma.trainee.update({ where: { id: trainee.id }, data: { userId: user.id } });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: { scope: "SELF", departmentId: null },
      create: { userId: user.id, roleId: role.id, scope: "SELF" },
    });
  }
  console.log(`✓ ${trainees.length} trainee sign-ins ready (${created} created, ${renamed} moved to batch-chest)`);
}

async function seedStaff() {
  const departments = await prisma.department.findMany();
  const deptId = (code) => departments.find((department) => department.code === code)?.id ?? null;

  // The establishment in the order the centre publishes it: Principal first,
  // then Deputy Principals, Inspector rank, Sub-Inspector rank, staff officers,
  // instructors and ministerial/support posts. Employee codes run with that order.
  const staff = [
    { employeeCode: "PTC-AKL-001", fullName: "Shri. R. D. Patil", designation: "Principal", rank: "Dy.S.P.", dept: "ADMIN", mobile: "9822000001", joiningDate: "2021-06-01" },
    { employeeCode: "PTC-AKL-002", fullName: "Smt. S. A. Kulkarni", designation: "Deputy Principal (Administration)", rank: "PSI", dept: "ADMIN", mobile: "9822000002", joiningDate: "2021-06-14" },
    { employeeCode: "PTC-AKL-003", fullName: "Shri. D. B. Pawar", designation: "Deputy Principal (Training)", rank: "PSI", dept: "ACADEMIC", mobile: "9822000003", joiningDate: "2021-06-14" },
    { employeeCode: "PTC-AKL-004", fullName: "Shri. B. D. Jagtap", designation: "Police Inspector", rank: "PI", dept: "DRILL", mobile: "9822000004", joiningDate: "2021-08-02" },
    { employeeCode: "PTC-AKL-005", fullName: "Shri. V. B. Karvekar", designation: "Police Inspector", rank: "PI", dept: "WEAPON", mobile: "9822000005", joiningDate: "2021-08-02" },
    { employeeCode: "PTC-AKL-006", fullName: "Shri. H. B. Mane Patil", designation: "Police Inspector", rank: "PI", dept: "PT", mobile: "9822000006", joiningDate: "2022-01-10" },
    { employeeCode: "PTC-AKL-007", fullName: "Smt. S. D. Godse", designation: "Police Inspector", rank: "PI", dept: "LAW", mobile: "9822000007", joiningDate: "2022-01-10" },
    { employeeCode: "PTC-AKL-008", fullName: "Shri. S. S. Ghatge", designation: "Reserve Police Inspector", rank: "RPI", dept: "ADMIN", mobile: "9822000008", joiningDate: "2022-03-07" },
    { employeeCode: "PTC-AKL-009", fullName: "Smt. A. J. Pawar", designation: "Assistant Police Inspector", rank: "API", dept: "HOSTEL", mobile: "9822000009", joiningDate: "2022-03-07" },
    { employeeCode: "PTC-AKL-010", fullName: "Shri. S. S. Pawar", designation: "Assistant Police Inspector", rank: "API", dept: "DRILL", mobile: "9822000010", joiningDate: "2022-06-20" },
    { employeeCode: "PTC-AKL-011", fullName: "Smt. V. V. Kore", designation: "Assistant Police Inspector", rank: "API", dept: "ACADEMIC", mobile: "9822000011", joiningDate: "2022-06-20" },
    { employeeCode: "PTC-AKL-012", fullName: "Shri. V. B. Sawant", designation: "Assistant Police Inspector", rank: "API", dept: "WEAPON", mobile: "9822000012", joiningDate: "2022-09-05" },
    { employeeCode: "PTC-AKL-013", fullName: "Shri. A. B. Patil", designation: "Police Sub-Inspector", rank: "PSI", dept: "DRILL", mobile: "9822000013", joiningDate: "2023-01-09" },
    { employeeCode: "PTC-AKL-014", fullName: "Shri. P. R. Patil", designation: "Police Sub-Inspector", rank: "PSI", dept: "PT", mobile: "9822000014", joiningDate: "2023-01-09" },
    { employeeCode: "PTC-AKL-015", fullName: "Shri. R. K. Karnalkar", designation: "Police Sub-Inspector", rank: "PSI", dept: "LAW", mobile: "9822000015", joiningDate: "2023-04-17" },
    { employeeCode: "PTC-AKL-016", fullName: "Smt. M. S. Chavan", designation: "Police Sub-Inspector", rank: "PSI", dept: "HOSTEL", mobile: "9822000016", joiningDate: "2023-04-17" },
    { employeeCode: "PTC-AKL-017", fullName: "Shri. N. G. Gadale", designation: "Reserve Police Sub-Inspector", rank: "RPSI", dept: "STORES", mobile: "9822000017", joiningDate: "2023-07-03" },
    { employeeCode: "PTC-AKL-018", fullName: "Smt. R. D. Patil", designation: "Law Director", rank: "Law Director", dept: "LAW", mobile: "9822000018", joiningDate: "2021-11-15" },
    { employeeCode: "PTC-AKL-019", fullName: "Shri. S. M. Deshmukh", designation: "Administrative Officer", rank: "PSI", dept: "ADMIN", mobile: "9822000019", joiningDate: "2021-11-15" },
    { employeeCode: "PTC-AKL-020", fullName: "Dr. M. A. Qureshi", designation: "Medical Officer", rank: "Medical Officer", dept: "MEDICAL", mobile: "9822000020", joiningDate: "2022-02-01" },
    { employeeCode: "PTC-AKL-021", fullName: "Shri. A. B. Shaikh", designation: "Drill Instructor", rank: "HC", dept: "DRILL", mobile: "9822000021", joiningDate: "2022-05-16" },
    { employeeCode: "PTC-AKL-022", fullName: "Smt. P. K. Joshi", designation: "Physical Training Instructor", rank: "PC", dept: "PT", mobile: "9822000022", joiningDate: "2022-05-16" },
    { employeeCode: "PTC-AKL-023", fullName: "Shri. V. G. Wankhede", designation: "Law Instructor", rank: "PSI", dept: "LAW", mobile: "9822000023", joiningDate: "2022-08-01" },
    { employeeCode: "PTC-AKL-024", fullName: "Shri. N. T. Bhosale", designation: "Weapon Instructor", rank: "HC", dept: "WEAPON", mobile: "9822000024", joiningDate: "2022-08-01" },
    { employeeCode: "PTC-AKL-025", fullName: "Shri. R. S. More", designation: "Computer Instructor", rank: "PC", dept: "ACADEMIC", mobile: "9822000025", joiningDate: "2023-02-13" },
    { employeeCode: "PTC-AKL-026", fullName: "Shri. K. S. Ingle", designation: "Quartermaster", rank: "PC", dept: "STORES", mobile: "9822000026", joiningDate: "2022-10-10" },
    { employeeCode: "PTC-AKL-027", fullName: "Smt. S. P. Bhise", designation: "Head Clerk", rank: "HC", dept: "ADMIN", mobile: "9822000027", joiningDate: "2022-10-10" },
    { employeeCode: "PTC-AKL-028", fullName: "Shri. G. R. Tayade", designation: "Clerk", rank: "PC", dept: "ADMIN", mobile: "9822000028", joiningDate: "2023-05-22" },
    { employeeCode: "PTC-AKL-029", fullName: "Shri. D. L. Suryawanshi", designation: "Store Keeper", rank: "PC", dept: "STORES", mobile: "9822000029", joiningDate: "2023-05-22" },
    { employeeCode: "PTC-AKL-030", fullName: "Shri. M. B. Rathod", designation: "Police Constable", rank: "PC", dept: "TRANSPORT", mobile: "9822000030", joiningDate: "2023-09-11" },
    { employeeCode: "PTC-AKL-031", fullName: "Shri. S. K. Wagh", designation: "Driver", rank: "PC", dept: "TRANSPORT", mobile: "9822000031", joiningDate: "2023-09-11" },
    { employeeCode: "PTC-AKL-032", fullName: "Smt. L. D. Meshram", designation: "Cook", rank: null, dept: "HOSTEL", mobile: "9822000032", joiningDate: "2024-01-08" },
  ];

  for (const person of staff) {
    const { dept, ...fields } = person;
    const data = {
      ...fields,
      departmentId: deptId(dept),
      joiningDate: fields.joiningDate ? new Date(`${fields.joiningDate}T00:00:00.000Z`) : null,
      status: "ACTIVE",
    };
    await prisma.staff.upsert({
      where: { employeeCode: fields.employeeCode },
      update: data,
      create: data,
    });
  }
  console.log(`✓ ${staff.length} staff records`);
}

async function seedAttendance() {
  const existing = await prisma.attendanceRecord.count();
  if (existing > 0) {
    console.log(`✓ ${existing} attendance rows already present`);
    return;
  }

  const batch = await prisma.batch.findUnique({ where: { code: "RC-2026-A" } });
  if (!batch) return;
  const trainees = await prisma.trainee.findMany({ where: { batchId: batch.id }, orderBy: { chestNo: "asc" } });
  const marker = await prisma.user.findUnique({ where: { username: "trainer" } });

  const days = [];
  const cursor = new Date(Date.now() - 7 * 86_400_000);
  while (days.length < 5) {
    const day = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate()));
    if (day.getUTCDay() !== 0) days.push(day);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  let count = 0;
  for (const date of days) {
    for (const [index, trainee] of trainees.entries()) {
      for (const session of ["MORNING", "AFTERNOON"]) {
        const absent = (index + date.getUTCDate() + (session === "MORNING" ? 0 : 7)) % 17 === 0;
        await prisma.attendanceRecord.create({
          data: {
            traineeId: trainee.id,
            date,
            session,
            status: absent ? "ABSENT" : "PRESENT",
            note: absent ? "Not reported" : null,
            markedBy: marker?.id ?? null,
          },
        });
        count++;
      }
    }
  }
  console.log(`✓ ${count} attendance rows over ${days.length} working days`);
}

async function seedLeaves() {
  if ((await prisma.leaveApplication.count()) > 0) {
    console.log("✓ leave applications already present");
    return;
  }

  const trainees = await prisma.trainee.findMany({ take: 3, orderBy: { admissionNo: "asc" } });
  const staff = await prisma.staff.findFirst({ orderBy: { employeeCode: "asc" } });
  const principal = await prisma.user.findUnique({ where: { username: "principal" } });
  const day = (offset) => new Date(Date.now() + offset * 86_400_000);

  if (trainees[0]) {
    await prisma.leaveApplication.create({
      data: {
        applicantType: "TRAINEE",
        traineeId: trainees[0].id,
        leaveType: "MEDICAL",
        fromDate: day(1),
        toDate: day(2),
        days: 2,
        reason: "Viral fever — medical certificate submitted to the medical section",
        status: "PENDING",
      },
    });
  }
  if (trainees[1]) {
    await prisma.leaveApplication.create({
      data: {
        applicantType: "TRAINEE",
        traineeId: trainees[1].id,
        leaveType: "CASUAL",
        fromDate: day(3),
        toDate: day(3),
        days: 1,
        reason: "Family function at home district",
        status: "PENDING",
      },
    });
  }
  if (trainees[2]) {
    await prisma.leaveApplication.create({
      data: {
        applicantType: "TRAINEE",
        traineeId: trainees[2].id,
        leaveType: "CASUAL",
        fromDate: day(-6),
        toDate: day(-5),
        days: 2,
        reason: "Sister's wedding",
        status: "APPROVED",
        decidedBy: principal?.id ?? null,
        decidedByName: principal?.fullName ?? "Principal",
        decidedAt: new Date(),
        decisionNote: "Approved; attendance adjusted",
      },
    });
  }
  if (staff) {
    await prisma.leaveApplication.create({
      data: {
        applicantType: "STAFF",
        staffId: staff.id,
        leaveType: "CASUAL",
        fromDate: day(5),
        toDate: day(5),
        days: 1,
        reason: "Personal work",
        status: "PENDING",
      },
    });
  }
  if (trainees[0]) {
    await prisma.leaveApplication.create({
      data: {
        applicantType: "TRAINEE",
        traineeId: trainees[0].id,
        leaveType: "SPECIAL",
        fromDate: day(-2),
        toDate: day(-1),
        days: 2,
        reason: "Appearance before the recruitment board at Akola",
        status: "APPROVED",
        decidedBy: principal?.id ?? null,
        decidedByName: principal?.fullName ?? "Principal",
        decidedAt: new Date(),
        decisionNote: "Approved. Report back at the main gate by 2200 hrs.",
      },
    });
  }
  console.log("✓ 5 leave applications");
}

// Gate passes are separate from leave: one currently valid, one already expired
// so the register and the recruit's own page show both states.
async function seedGatePasses() {
  if ((await prisma.gatePass.count()) > 0) {
    console.log("✓ gate passes already present");
    return;
  }

  const principal = await prisma.user.findUnique({ where: { username: "principal" } });
  const trainees = await prisma.trainee.findMany({ orderBy: { admissionNo: "asc" }, take: 3 });
  if (!principal || trainees.length === 0) {
    console.log("! gate pass seed skipped");
    return;
  }

  const now = Date.now();
  const hour = 3600 * 1000;
  const year = new Date(now).getFullYear();

  await prisma.gatePass.create({
    data: {
      passNo: `GP/${year}/0001`,
      traineeId: trainees[0].id,
      purpose: "Appearance before the recruitment board at Akola",
      destination: "District Police Office, Akola",
      fromAt: new Date(now - hour),
      toAt: new Date(now + 5 * hour),
      remarks: "Report at the main gate on return",
      issuedById: principal.id,
      issuedByName: principal.fullName,
    },
  });

  if (trainees[1]) {
    await prisma.gatePass.create({
      data: {
        passNo: `GP/${year}/0002`,
        traineeId: trainees[1].id,
        purpose: "Family medical emergency at home",
        destination: "Amravati",
        fromAt: new Date(now - 30 * hour),
        toAt: new Date(now - 24 * hour),
        issuedById: principal.id,
        issuedByName: principal.fullName,
      },
    });
  }

  console.log("✓ 2 gate passes (1 active, 1 expired)");
}

async function seedHostel() {
  if ((await prisma.bed.count()) > 0) {
    console.log("✓ hostel already present");
    return;
  }

  for (const [blockIndex, block] of [
    { name: "Block A — Vishranti", prefix: "A", floors: 2, wardenName: "Shri. K. S. Ingle" },
    { name: "Block B — Sahyadri", prefix: "B", floors: 2, wardenName: "Smt. P. K. Joshi" },
  ].entries()) {
    const record = await prisma.hostelBlock.create({
      data: { name: block.name, floors: block.floors, wardenName: block.wardenName },
    });
    for (let roomNo = 1; roomNo <= 6; roomNo++) {
      const room = await prisma.hostelRoom.create({
        data: {
          blockId: record.id,
          roomNumber: `${block.prefix}-${String(roomNo).padStart(2, "0")}`,
          capacity: 4,
          beds: { create: [1, 2, 3, 4].map((bedNumber) => ({ bedNumber })) },
        },
      });
      if (blockIndex === 0 && roomNo <= 5) {
        const beds = await prisma.bed.findMany({ where: { roomId: room.id }, orderBy: { bedNumber: "asc" } });
        const trainees = await prisma.trainee.findMany({
          where: { batchId: { not: null } },
          orderBy: { admissionNo: "asc" },
          skip: (roomNo - 1) * 4,
          take: 4,
        });
        for (const [index, bed] of beds.entries()) {
          if (trainees[index]) {
            await prisma.hostelAllocation.create({ data: { bedId: bed.id, traineeId: trainees[index].id } });
          }
        }
      }
    }
  }
  console.log("✓ 2 blocks, 12 rooms, 48 beds, 20 allocations");
}

async function seedStores() {
  const items = [
    { code: "UNI-SHIRT", name: "Uniform Shirt (Khaki)", category: "UNIFORM", unit: "NOS", minQty: 40 },
    { code: "UNI-PANT", name: "Uniform Trouser (Khaki)", category: "UNIFORM", unit: "NOS", minQty: 40 },
    { code: "UNI-BELT", name: "Uniform Belt", category: "UNIFORM", unit: "NOS", minQty: 25 },
    { code: "UNI-SHOE", name: "Duty Shoes", category: "UNIFORM", unit: "PAIR", minQty: 25 },
    { code: "PT-KIT", name: "PT Kit (Track Suit)", category: "UNIFORM", unit: "SET", minQty: 20 },
    { code: "STA-BUNDLE", name: "Stationery Bundle", category: "GENERAL", unit: "SET", minQty: 15 },
    { code: "EQ-MAT", name: "Drill Mat", category: "TRAINING", unit: "NOS", minQty: 5 },
    { code: "EQ-CONE", name: "Training Marker Cone", category: "TRAINING", unit: "NOS", minQty: 30 },
  ];

  let created = 0;
  for (const item of items) {
    const record = await prisma.item.upsert({ where: { code: item.code }, update: {}, create: item });
    if ((await prisma.stockEntry.count({ where: { itemId: record.id } })) === 0) {
      await prisma.stockEntry.create({
        data: {
          itemId: record.id,
          type: "IN",
          quantity: 100,
          reference: "OPENING",
          note: "Opening balance at ERP go-live",
          createdBy: "seed",
        },
      });
      created++;
    }
  }
  console.log(`✓ ${items.length} items, ${created} opening entries`);
}

async function seedExaminations() {
  if ((await prisma.assessment.count()) > 0) {
    console.log("✓ assessments already present");
    return;
  }

  const batch = await prisma.batch.findUnique({ where: { code: "RC-2026-A" } });
  if (!batch) return;
  const trainees = await prisma.trainee.findMany({ where: { batchId: batch.id }, orderBy: { chestNo: "asc" } });
  const subjects = await prisma.subject.findMany();
  const subjectId = (code) => subjects.find((subject) => subject.code === code)?.id ?? null;
  const principal = await prisma.user.findUnique({ where: { username: "principal" } });

  const assessments = [
    { title: "IPC & CrPC — Mid Term", kind: "THEORY", subject: "LAW-01", dayOffset: -12, maxMarks: 100, passMarks: 40 },
    { title: "Foot Drill — Practical", kind: "DRILL", subject: "DRILL-01", dayOffset: -6, maxMarks: 50, passMarks: 20 },
    { title: "Endurance & PT Test", kind: "PT", subject: "PT-01", dayOffset: -2, maxMarks: 60, passMarks: 24 },
  ];

  for (const assessment of assessments) {
    const record = await prisma.assessment.create({
      data: {
        title: assessment.title,
        kind: assessment.kind,
        date: new Date(Date.now() + assessment.dayOffset * 86_400_000),
        maxMarks: assessment.maxMarks,
        passMarks: assessment.passMarks,
        batchId: batch.id,
        subjectId: subjectId(assessment.subject),
      },
    });

    for (const [index, trainee] of trainees.entries()) {
      const absent = (index + assessment.maxMarks) % 23 === 0;
      const ratio = 0.55 + ((index * 7) % 40) / 100;
      await prisma.mark.create({
        data: {
          assessmentId: record.id,
          traineeId: trainee.id,
          absent,
          marks: absent ? null : Math.min(assessment.maxMarks, Math.round(assessment.maxMarks * ratio)),
          enteredBy: principal?.fullName ?? "seed",
        },
      });
    }
  }
  console.log(`✓ 3 assessments with ${trainees.length * 3} marks`);
}

async function seedWelfare() {
  if ((await prisma.fitnessRecord.count()) === 0) {
    const trainees = await prisma.trainee.findMany({ take: 24, orderBy: { admissionNo: "asc" } });
    const officer = await prisma.staff.findFirst({ where: { designation: { contains: "Physical" } } });
    for (const [index, trainee] of trainees.entries()) {
      const run = 780 + (index % 12) * 18;
      await prisma.fitnessRecord.create({
        data: {
          traineeId: trainee.id,
          recordedAt: new Date(Date.now() - (index % 5) * 86_400_000),
          heightCm: 165 + (index % 12),
          weightKg: 58 + (index % 15),
          runSeconds: run,
          pushUps: 18 + (index % 20),
          sitUps: 20 + (index % 22),
          verdict: run <= 900 ? "PASS" : "FAIL",
          recordedByName: officer?.fullName ?? "PT Instructor",
        },
      });
    }
    console.log(`✓ ${trainees.length} fitness records`);
  } else {
    console.log("✓ fitness records already present");
  }

  if ((await prisma.medicalRecord.count()) === 0) {
    const trainees = await prisma.trainee.findMany({ take: 6, orderBy: { admissionNo: "asc" } });
    const doctor = await prisma.staff.findFirst({ where: { designation: { contains: "Medical" } } });
    const categories = ["EXAMINATION", "INCIDENT", "REFERRAL", "FITNESS"];
    for (const [index, trainee] of trainees.entries()) {
      await prisma.medicalRecord.create({
        data: {
          traineeId: trainee.id,
          examinedAt: new Date(Date.now() - index * 86_400_000),
          category: categories[index % categories.length],
          fitness: index === 2 ? "UNDER_TREATMENT" : index === 4 ? "UNFIT" : "FIT",
          notes:
            index === 2
              ? "Ankle sprain during drill; rest for five days and review."
              : index === 4
                ? "Low haemoglobin; iron supplementation advised, review in two weeks."
                : "Routine examination, no abnormality detected.",
          officerName: doctor?.fullName ?? "Medical Officer",
        },
      });
    }
    console.log("✓ 6 medical records");
  }

  if ((await prisma.disciplinaryCase.count()) === 0) {
    const trainees = await prisma.trainee.findMany({ take: 2, skip: 4, orderBy: { admissionNo: "asc" } });
    const principal = await prisma.user.findUnique({ where: { username: "principal" } });
    if (trainees[0]) {
      await prisma.disciplinaryCase.create({
        data: {
          caseNo: `PTC/DISC/2026/001`,
          traineeId: trainees[0].id,
          category: "CONDUCT",
          description: "Repeated late reporting to morning parade after warning.",
          status: "OPEN",
          openedByName: principal?.fullName ?? "Principal",
        },
      });
    }
    if (trainees[1]) {
      await prisma.disciplinaryCase.create({
        data: {
          caseNo: `PTC/DISC/2026/002`,
          traineeId: trainees[1].id,
          category: "ABSENCE",
          description: "Unauthorised absence from hostel after restricted hours.",
          status: "CLOSED",
          outcome: "Written warning issued; counselling recorded.",
          openedByName: principal?.fullName ?? "Principal",
          closedAt: new Date(Date.now() - 86_400_000),
        },
      });
    }
    console.log("✓ 2 disciplinary cases");
  }
}

async function seedOffice() {
  if ((await prisma.registerEntry.count()) === 0) {
    const clerk = await prisma.user.findUnique({ where: { username: "admin" } });
    const entries = [
      { direction: "INWARD", number: "PTC/IN/2026/101", party: "Director General of Police, Training", subject: "Circular on revised recruit syllabus", dayOffset: -9 },
      { direction: "INWARD", number: "PTC/IN/2026/102", party: "District Superintendent of Police, Akola", subject: "Nomination of recruits for batch 2026-B", dayOffset: -7 },
      { direction: "INWARD", number: "PTC/IN/2026/103", party: "Government Medical College, Akola", subject: "Medical fitness reports for batch 2026-A", dayOffset: -5 },
      { direction: "INWARD", number: "PTC/IN/2026/104", party: "Office of the Principal, PTC Nagpur", subject: "Inter-unit drill competition invitation", dayOffset: -3 },
      { direction: "OUTWARD", number: "PTC/OUT/2026/201", party: "Director General of Police, Training", subject: "Monthly training progress report — October", dayOffset: -6 },
      { direction: "OUTWARD", number: "PTC/OUT/2026/202", party: "Superintendent of Police, Akola", subject: "Return of recruit on medical grounds", dayOffset: -4 },
      { direction: "OUTWARD", number: "PTC/OUT/2026/203", party: "Accounts Officer, State Police Headquarters", subject: "Expenditure statement for the quarter", dayOffset: -2 },
    ];
    for (const entry of entries) {
      await prisma.registerEntry.create({
        data: {
          direction: entry.direction,
          number: entry.number,
          entryDate: new Date(Date.now() + entry.dayOffset * 86_400_000),
          party: entry.party,
          subject: entry.subject,
          createdBy: clerk?.fullName ?? "seed",
        },
      });
    }
    console.log(`✓ ${entries.length} inward/outward register entries`);
  }

  if ((await prisma.budgetHead.count()) === 0) {
    const heads = [
      { code: "TRAIN", name: "Training & Instruction", allocatedPaise: 120000000 },
      { code: "MESS", name: "Mess & Rations", allocatedPaise: 85000000 },
      { code: "MAINT", name: "Building Maintenance", allocatedPaise: 45000000 },
      { code: "FLEET", name: "Vehicles & Fuel", allocatedPaise: 30000000 },
    ];
    const created = [];
    for (const head of heads) {
      created.push(await prisma.budgetHead.create({ data: head }));
    }

    const accountant = await prisma.user.findUnique({ where: { username: "admin" } });
    const principal = await prisma.user.findUnique({ where: { username: "principal" } });
    const expenses = [
      { head: 0, vendor: "Maharashtra Stationery Mart", description: "Training manuals and stationery for batch 2026-A", amountPaise: 4850000, status: "PAID", dayOffset: -18 },
      { head: 1, vendor: "Shree Annapurna Suppliers", description: "Monthly ration supply — October", amountPaise: 12400000, status: "APPROVED", dayOffset: -12 },
      { head: 2, vendor: "Sai Electricals", description: "Repair of hostel block B lighting", amountPaise: 2375000, status: "PENDING", dayOffset: -5 },
      { head: 3, vendor: "HP Fuel Station, Akola", description: "Diesel for training vehicles", amountPaise: 1860000, status: "PAID", dayOffset: -8 },
      { head: 1, vendor: "Akola Fresh Vegetables", description: "Weekly vegetable supply", amountPaise: 1960000, status: "PENDING", dayOffset: -1 },
    ];

    for (const expense of expenses) {
      await prisma.expense.create({
        data: {
          headId: created[expense.head].id,
          expenseDate: new Date(Date.now() + expense.dayOffset * 86_400_000),
          amountPaise: expense.amountPaise,
          vendor: expense.vendor,
          description: expense.description,
          status: expense.status,
          createdBy: accountant?.fullName ?? "seed",
          approvedByName: expense.status === "PENDING" ? null : principal?.fullName ?? "Principal",
          approvedAt: expense.status === "PENDING" ? null : new Date(),
        },
      });
    }
    console.log(`✓ 4 budget heads, ${expenses.length} expenses`);
  }

  if ((await prisma.vehicle.count()) === 0) {
    const vehicles = [
      { registration: "MH-30-G-1234", kind: "JEEP", model: "Mahindra Bolero", driverName: "Const. R. S. Jadhav", driverLicence: "MH3020180001234", insuranceExpiry: new Date(Date.now() + 210 * 86_400_000), fitnessExpiry: new Date(Date.now() + 95 * 86_400_000), odometer: 48210 },
      { registration: "MH-30-G-5678", kind: "BUS", model: "Tata Starbus", driverName: "Const. P. L. More", driverLicence: "MH3020160005678", insuranceExpiry: new Date(Date.now() + 40 * 86_400_000), fitnessExpiry: new Date(Date.now() + 300 * 86_400_000), odometer: 121440 },
      { registration: "MH-30-G-9012", kind: "CAR", model: "Maruti Ciaz", driverName: "Const. A. K. Pawar", driverLicence: "MH3020190009012", insuranceExpiry: new Date(Date.now() + 12 * 86_400_000), fitnessExpiry: new Date(Date.now() + 150 * 86_400_000), odometer: 32980 },
      { registration: "MH-30-G-3456", kind: "AMBULANCE", model: "Force Traveller", driverName: "Const. S. D. Chavan", driverLicence: "MH3020150003456", insuranceExpiry: new Date(Date.now() + 320 * 86_400_000), fitnessExpiry: new Date(Date.now() + 60 * 86_400_000), odometer: 74220 },
    ];
    for (const [index, vehicle] of vehicles.entries()) {
      const record = await prisma.vehicle.create({ data: vehicle });
      for (let fill = 1; fill <= 3; fill++) {
        await prisma.fuelLog.create({
          data: {
            vehicleId: record.id,
            filledAt: new Date(Date.now() - (fill * 9 + index) * 86_400_000),
            litres: 35 + index * 5 + fill,
            amountPaise: (35 + index * 5 + fill) * 9600,
            odometer: vehicle.odometer - (4 - fill) * 420,
          },
        });
      }
    }
    console.log("✓ 4 vehicles with fuel logs");
  }

  if ((await prisma.messMenu.count()) === 0) {
    const meals = [
      { meal: "BREAKFAST", items: "Poha, banana, tea" },
      { meal: "LUNCH", items: "Rice, chapati, dal, seasonal vegetable, salad" },
      { meal: "DINNER", items: "Chapati, mixed vegetable, dal, rice, milk" },
    ];
    const today = new Date();
    for (let day = 0; day < 7; day++) {
      const menuDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + day));
      for (const meal of meals) {
        await prisma.messMenu.create({
          data: { menuDate, meal: meal.meal, items: meal.items, headcount: 96 },
        });
      }
    }
    console.log("✓ 21 mess menu entries for 7 days");
  }

  if ((await prisma.announcement.count()) === 0) {
    const principal = await prisma.user.findUnique({ where: { username: "principal" } });
    const batch = await prisma.batch.findUnique({ where: { code: "RC-2026-A" } });
    const announcements = [
      { title: "Quarterly drill competition", body: "The inter-squad drill competition will be held on the parade ground at 0700 hours. Squad commanders to submit nominal rolls by Friday.", audience: "ALL", isPublic: true },
      { title: "Medical camp — batch 2026-A", body: "A medical camp for batch 2026-A will be conducted in the medical section on Saturday. Trainees to report fasting where indicated.", audience: "BATCH", batchId: batch?.id ?? null, isPublic: false },
      { title: "Revised mess timings", body: "From Monday, dinner service will be from 1930 to 2030 hours. Wardens to display the revised menu on the mess board.", audience: "ALL", isPublic: true },
      { title: "Instructor briefing", body: "All instructors to attend a briefing on the revised assessment weightages in the conference hall at 1600 hours.", audience: "TRAINER", isPublic: false },
    ];
    for (const item of announcements) {
      await prisma.announcement.create({
        data: {
          ...item,
          publishedAt: new Date(),
          authorName: principal?.fullName ?? "Principal",
        },
      });
    }
    console.log(`✓ ${announcements.length} announcements (2 public)`);
  }
}

async function seedEnrollments() {
  if ((await prisma.enrollment.count()) > 0) {
    console.log("✓ enrolment applications already present");
    return;
  }

  const batch = await prisma.batch.findUnique({ where: { code: "RC-2026-B" } });
  const principal = await prisma.user.findUnique({ where: { username: "principal" } });

  await prisma.enrollment.create({
    data: {
      reference: `PTC/ENR/${new Date().getFullYear()}/0001`,
      chestNo: "118",
      fullName: "PRANAV SANDEEP DESHMUKH",
      dateOfBirth: new Date("2002-04-17T00:00:00.000Z"),
      gender: "MALE",
      religion: "Hindu",
      caste: "Maratha",
      category: "OPEN",
      maritalStatus: "SINGLE",
      mobile: "9822014477",
      whatsapp: "9822014477",
      district: "Akola",
      taluka: "Akot",
      address: "Plot 14, Shivaji Nagar, Akot",
      pincode: "444101",
      policeStation: "Akot City",
      unit: "SRPF Gr. 12, Akola",
      education: "B.A. (Psychology)",
      bloodGroup: "B+",
      heightCm: 173,
      weightKg: 68,
      appointmentCategory: "GENERAL",
      appointmentType: "GENERAL",
      preferredBatchId: batch?.id ?? null,
      squadName: "A",
    },
  });

  await prisma.enrollment.create({
    data: {
      reference: `PTC/ENR/${new Date().getFullYear()}/0002`,
      chestNo: "119",
      fullName: "SNEHAL VIJAY KAKADE",
      dateOfBirth: new Date("2001-11-02T00:00:00.000Z"),
      gender: "FEMALE",
      religion: "Buddhist",
      caste: "Mahar",
      category: "SC",
      maritalStatus: "SINGLE",
      mobile: "9975012233",
      district: "Washim",
      taluka: "Karanja",
      unit: "SRPF Gr. 12, Akola",
      education: "B.Com.",
      bloodGroup: "O+",
      heightCm: 162,
      weightKg: 55,
      status: "REJECTED",
      decisionNote: "Height below the minimum for the applied category; advised to reapply after verification.",
      decidedByName: principal?.fullName ?? "Principal",
      decidedAt: new Date(Date.now() - 3 * 86_400_000),
    },
  });

  console.log("✓ 1 pending and 1 rejected enrolment application");
}

/**
 * The vendor's own account. It is not demo data: it exists in every installation
 * and is the only login that opens /developer (licence issuing + settings).
 * The password is set when the account is first created and is never printed.
 */
async function seedDeveloper() {
  const role = await prisma.role.findUnique({ where: { code: "DEVELOPER" } });
  if (!role) {
    console.warn("! DEVELOPER role missing — catalogue not seeded");
    return;
  }

  const username = "anurag.bawaskar";
  const existing = await prisma.user.findUnique({ where: { username } });
  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: { fullName: "Anurag Bawaskar", isActive: true },
      })
    : await prisma.user.create({
        data: {
          username,
          fullName: "Anurag Bawaskar",
          passwordHash: await bcrypt.hash("Anurag@268724", 10),
        },
      });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    update: { scope: "GLOBAL", departmentId: null },
    create: { userId: user.id, roleId: role.id, scope: "GLOBAL", departmentId: null },
  });
  console.log(
    existing
      ? "✓ developer account present (console + licence issuing)"
      : "✓ developer account created (console + licence issuing)"
  );
}

async function main() {
  await seedCatalogue();
  await seedUsers();
  await seedDeveloper();
  const { batches } = await seedTraining();
  await seedTrainees(batches);
  await seedTraineeLogins();
  await seedStaff();
  await seedAttendance();
  await seedLeaves();
  await seedGatePasses();
  await seedHostel();
  await seedStores();
  await seedExaminations();
  await seedWelfare();
  await seedOffice();
  await seedEnrollments();
  await seedStaffInvite();

  const trainer = await prisma.user.findUnique({ where: { username: "trainer" } });
  const batchA = batches["RC-2026-A"];
  if (trainer && batchA) {
    await prisma.batchTrainer.upsert({
      where: { batchId_userId: { batchId: batchA.id, userId: trainer.id } },
      update: {},
      create: { batchId: batchA.id, userId: trainer.id },
    });
  }

  await prisma.auditLog.create({
    data: {
      actorName: "system",
      capability: "settings.manage",
      action: "SEED",
      entityType: "System",
      summary: "Demo data seeded: catalogue, accounts, batches, trainees, attendance, hostel and stores",
    },
  });

  console.log("\nSeed complete.");
}

// One open registration link for demonstration; the administrative officer issues
// the real ones from /staff/registrations.
async function seedStaffInvite() {
  const token = "PTC-STAFF-DEMO";
  const existing = await prisma.staffInvite.findUnique({ where: { token } });
  if (existing) {
    console.log("✓ staff registration link already present");
    return;
  }
  const admin = await prisma.user.findUnique({ where: { username: "admin" } });
  await prisma.staffInvite.create({
    data: {
      token,
      note: "Demonstration link — replace before going live",
      createdById: admin?.id ?? null,
      createdByName: admin?.fullName ?? "Administrative Officer",
      expiresAt: new Date(Date.now() + 180 * 86_400_000),
    },
  });
  console.log("✓ staff registration link: /staff/register?token=" + token);
}

// The catalogue and developer seed are reused by prisma/bootstrap.js for a real
// installation (no demo staff, trainees or attendance).
module.exports = { prisma, seedCatalogue, seedDeveloper };

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(error);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
