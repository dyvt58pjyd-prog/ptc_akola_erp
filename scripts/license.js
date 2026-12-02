#!/usr/bin/env node
/**
 * Vendor-side licence tool for PTC Akola ERP.
 *
 * The private key stays on the vendor's machine (keys/ is git-ignored); the app
 * ships only the matching public key, so a customer cannot mint a licence.
 *
 *   node scripts/license.js keygen
 *   node scripts/license.js installation
 *   node scripts/license.js issue --to "Police Training Centre, Akola" --days 365
 *   node scripts/license.js issue --to "Demo" --iid "*" --days 30
 *   node scripts/license.js verify "PTC-LIC1...."
 *
 * A licence is valid for `--days` (365 by default) from the moment it is issued.
 * Renewal is simply issuing a new key: pasting it on /license replaces the old
 * term and extends the expiry.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const PREFIX = "PTC-LIC1";
const ROOT = path.resolve(__dirname, "..");
const KEY_DIR = path.join(ROOT, "keys");
const PRIVATE_KEY_PATH =
  process.env.LICENSE_PRIVATE_KEY_PATH || path.join(KEY_DIR, "license-private.pem");

function base64url(buffer) {
  return Buffer.from(buffer).toString("base64url");
}

function normalizeInstallationId(value) {
  const hex = String(value).replace(/[^a-fA-F0-9]/g, "").toUpperCase();
  return hex.match(/.{1,4}/g)?.join("-") ?? String(value).toUpperCase();
}

/**
 * The installation ID is minted once by the app and stored in the installation's
 * database, so it survives rebuilds, network-card changes and another Wi-Fi
 * network. Run this command inside the installation's own erp/ directory.
 */
async function storedInstallationId() {
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  try {
    const row = await prisma.license.findUnique({ where: { id: "current" } });
    return row?.installationId ? normalizeInstallationId(row.installationId) : null;
  } finally {
    await prisma.$disconnect();
  }
}

function readPrivateKey() {
  if (!fs.existsSync(PRIVATE_KEY_PATH)) {
    console.error(`Private key not found at ${PRIVATE_KEY_PATH}\nRun: node scripts/license.js keygen`);
    process.exit(1);
  }
  return crypto.createPrivateKey(fs.readFileSync(PRIVATE_KEY_PATH, "utf8"));
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let index = 0; index < argv.length; index++) {
    const token = argv[index];
    if (token.startsWith("--")) {
      const [name, inline] = token.slice(2).split("=");
      if (inline !== undefined) {
        args[name] = inline;
      } else if (argv[index + 1] && !argv[index + 1].startsWith("--")) {
        args[name] = argv[++index];
      } else {
        args[name] = true;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function commandKeygen() {
  fs.mkdirSync(KEY_DIR, { recursive: true });
  if (fs.existsSync(PRIVATE_KEY_PATH)) {
    const publicKey = crypto.createPublicKey(readPrivateKey()).export({ type: "spki", format: "pem" });
    console.log(`A private key already exists at ${PRIVATE_KEY_PATH} — keeping it.\n`);
    console.log("Public key (must match src/lib/license-key.ts):\n");
    console.log(publicKey);
    return;
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  const privatePem = privateKey.export({ type: "pkcs8", format: "pem" });
  const publicPem = publicKey.export({ type: "spki", format: "pem" });
  fs.writeFileSync(PRIVATE_KEY_PATH, privatePem, { mode: 0o600 });
  fs.writeFileSync(path.join(KEY_DIR, "license-public.pem"), publicPem);
  console.log(`Private key written to ${PRIVATE_KEY_PATH} (keep this file, never ship it).\n`);
  console.log("Public key — paste into src/lib/license-key.ts:\n");
  console.log(publicPem);
}

async function commandIssue(args) {
  const to = typeof args.to === "string" ? args.to.trim() : "";
  if (!to) {
    console.error('Missing --to "Customer name".');
    process.exit(1);
  }
  const days = Number(args.days ?? 365);
  if (!Number.isFinite(days) || days < 1) {
    console.error("--days must be a positive number.");
    process.exit(1);
  }
  const installation =
    args["no-bind"] || args.iid === "*"
      ? "*"
      : typeof args.iid === "string"
        ? normalizeInstallationId(args.iid)
        : await storedInstallationId();
  if (!installation) {
    console.error(
      "No installation ID is stored on this server yet. Open the app's /license screen once, or pass --iid <id>."
    );
    process.exit(1);
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + Math.round(days * 86_400);
  const payload = {
    v: 1,
    to,
    iid: installation,
    plan: typeof args.plan === "string" ? args.plan : "PTC ERP — Annual",
    iat: issuedAt,
    exp: expiresAt,
  };

  const body = base64url(JSON.stringify(payload));
  const signed = `${PREFIX}.${body}`;
  const signature = crypto.sign(null, Buffer.from(signed), readPrivateKey());
  const key = `${signed}.${base64url(signature)}`;

  const format = (seconds) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "medium" }).format(
      new Date(seconds * 1000)
    );

  console.log(`Issued to   : ${payload.to}`);
  console.log(`Plan        : ${payload.plan}`);
  console.log(`Installation: ${installation === "*" ? "unbound (runs on any machine)" : installation}`);
  console.log(`Valid       : ${format(issuedAt)} → ${format(expiresAt)} (${days} days)\n`);
  console.log(key);
  console.log("\nPaste this key on the /license screen of that installation.");
}

function commandVerify(args) {
  const key = typeof args._[0] === "string" ? args._[0].trim() : "";
  if (!key) {
    console.error("Usage: node scripts/license.js verify <key>");
    process.exit(1);
  }
  const parts = key.replace(/\s+/g, "").split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX) {
    console.error("Not a PTC-LIC1 key.");
    process.exit(1);
  }
  const publicKey = crypto.createPublicKey(readPrivateKey());
  const ok = crypto.verify(null, Buffer.from(`${parts[0]}.${parts[1]}`), publicKey, Buffer.from(parts[2], "base64url"));
  if (!ok) {
    console.error("Signature does not match this key pair.");
    process.exit(1);
  }
  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  console.log(JSON.stringify(payload, null, 2));
  console.log(payload.exp * 1000 > Date.now() ? "\nStatus: VALID" : "\nStatus: EXPIRED");
}

async function commandInstallation() {
  const id = await storedInstallationId();
  if (!id) {
    console.error("No installation ID is stored on this server yet. Open the app's /license screen once.");
    process.exit(1);
  }
  console.log(id);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);

  switch (command) {
    case "keygen":
      commandKeygen();
      break;
    case "installation":
      await commandInstallation();
      break;
    case "issue":
      await commandIssue(args);
      break;
    case "verify":
      commandVerify(args);
      break;
    default:
      console.log(
        "PTC Akola ERP licence tool\n\n" +
          "  keygen                              create the vendor key pair (once)\n" +
          "  installation                        print this installation's stored ID\n" +
          '  issue --to "Name" [--days 365]      issue a licence for this installation\n' +
          '  issue --to "Name" --iid <id>        issue for a customer installation\n' +
          '  issue --to "Name" --no-bind         issue a portable licence\n' +
          "  verify <key>                        check a key against the public key\n"
      );
  }
}

main().catch((cause) => {
  console.error(cause instanceof Error ? cause.message : cause);
  process.exit(1);
});
