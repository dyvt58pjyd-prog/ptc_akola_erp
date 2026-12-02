import { MessageSquareText, Send, TriangleAlert } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import RecordAction from "@/components/RecordAction";
import { resendSms, sendAlert } from "@/app/actions/messaging";
import { providerStatus } from "@/lib/sms";
import { formatDateTime, istToday } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  await requirePermission("sms.send");

  const [provider, trainees, batches, messages] = await Promise.all([
    providerStatus(),
    prisma.trainee.findMany({
      where: { status: "IN_TRAINING" },
      select: {
        id: true,
        chestNo: true,
        fullName: true,
        mobile: true,
        batch: { select: { code: true } },
      },
      orderBy: [{ batch: { code: "asc" } }, { chestNo: "asc" }],
      take: 400,
    }),
    prisma.batch.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, code: true, name: true, _count: { select: { trainees: true } } },
      orderBy: { code: "asc" },
    }),
    prisma.smsMessage.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
  ]);

  const today = istToday().getTime();
  const sentToday = messages.filter((message) => message.createdAt.getTime() >= today);
  const queued = messages.filter((message) => message.status !== "FAILED").length;
  const failed = messages.filter((message) => message.status === "FAILED").length;
  const withoutMobile = trainees.filter((trainee) => !trainee.mobile).length;

  return (
    <div>
      <PageHeader
        kicker="Module O · Communication"
        title="SMS alerts"
        description="Send a service message to a recruit, a whole batch or a number given by the office. Every attempt is kept in the outbox with sent.dm's own message id, so what left the centre can always be accounted for."
        actions={
          <span className={provider.smsConfigured ? "badge badge-green" : "badge badge-gold"}>
            {provider.smsConfigured ? "SMS CHANNEL READY" : "CHANNEL NOT CONFIGURED"}
          </span>
        }
      />

      <div className="stat-grid">
        <Stat
          label="Messages"
          value={messages.length}
          hint={`${sentToday.length} attempted today`}
          icon={<MessageSquareText size={17} />}
        />
        <Stat label="Queued" value={queued} hint="Accepted by sent.dm" tone="good" />
        <Stat label="Failed" value={failed} hint="Refused or unreachable" tone={failed > 0 ? "bad" : "navy"} />
        <Stat
          label="No mobile"
          value={withoutMobile}
          hint="Trainees in training without a number"
          tone={withoutMobile > 0 ? "warn" : "good"}
        />
      </div>

      {!provider.keyPresent || !provider.smsConfigured ? (
        <div className="alert alert-error" style={{ marginBottom: "1rem" }}>
          <TriangleAlert size={15} />
          <span>
            {!provider.keyPresent
              ? "SENTDM_API_KEY is not set on the server, so nothing can be sent."
              : !provider.reachable
                ? `sent.dm could not be read: ${provider.error ?? "unknown error"}.`
                : `The sent.dm account "${provider.account ?? "unknown"}" has no SMS channel configured yet${
                    provider.sendingNumber ? "" : " and no sending number"
                  }. Add an SMS sender in the sent.dm dashboard; until then sent.dm will refuse every message.`}
          </span>
        </div>
      ) : null}

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ marginBottom: "0.3rem" }}>Compose</h2>
        <p className="muted small" style={{ marginBottom: "0.9rem" }}>
          The message is sent as written, so keep it short, identify the centre and never put confidential case or medical
          details in an SMS. Numbers are converted to E.164 (+91) automatically.
        </p>
        <ActionForm action={sendAlert} submitLabel="Send SMS">
          <div className="row-3">
            <div className="field">
              <label>
                Send to <span className="req">*</span>
              </label>
              <select name="target" className="select" defaultValue="trainee">
                <option value="trainee">One trainee</option>
                <option value="batch">Every trainee in a batch</option>
                <option value="number">A number given by the office</option>
              </select>
            </div>
            <div className="field">
              <label>Trainee (chest number)</label>
              <select name="traineeId" className="select" defaultValue="">
                <option value="">— choose —</option>
                {trainees.map((trainee) => (
                  <option key={trainee.id} value={trainee.id}>
                    Chest {trainee.chestNo} · {trainee.fullName}
                    {trainee.batch ? ` · ${trainee.batch.code}` : ""}
                    {trainee.mobile ? "" : " · no mobile"}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Batch (for a batch send)</label>
              <select name="batchId" className="select" defaultValue="">
                <option value="">— choose —</option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.code} — {batch.name} ({batch._count.trainees})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="row-3">
            <div className="field">
              <label>Mobile number (10 digits, for an ad-hoc send)</label>
              <input name="phone" className="input" inputMode="numeric" placeholder="98220 00000" />
            </div>
            <div className="field">
              <label>Recipient name (ad-hoc)</label>
              <input name="name" className="input" placeholder="Guardian of chest 12" />
            </div>
            <div className="field">
              <label>Characters</label>
              <input className="input" value="480 maximum" readOnly disabled />
            </div>
          </div>
          <div className="field">
            <label>
              Message <span className="req">*</span>
            </label>
            <textarea
              name="body"
              className="textarea"
              rows={3}
              required
              minLength={5}
              maxLength={480}
              placeholder="PTC Akola: tomorrow's parade moves to 0600 hrs. Report at the drill ground by 0545. — Office"
            />
          </div>
        </ActionForm>
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2>Outbox</h2>
            <p className="muted small">Latest 40 attempts, newest first. Delivery status is tracked by sent.dm against the message id.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Attempted</th>
                <th>To</th>
                <th>Message</th>
                <th>Status</th>
                <th className="right">Action</th>
              </tr>
            </thead>
            <tbody>
              {messages.length === 0 ? (
                <EmptyRow colSpan={5} message="Nothing has been sent yet." />
              ) : (
                messages.map((message) => (
                  <tr key={message.id}>
                    <td className="nowrap small">{formatDateTime(message.createdAt)}</td>
                    <td>
                      <span className="cell-strong">{message.recipient ?? message.to}</span>
                      <span className="cell-sub">
                        {message.to} · {message.category.toLowerCase()}
                      </span>
                    </td>
                    <td className="small" style={{ maxWidth: 420 }}>
                      {message.body}
                    </td>
                    <td>
                      <span
                        className={
                          message.status === "FAILED"
                            ? "badge badge-red"
                            : message.status === "QUEUED"
                              ? "badge badge-green"
                              : "badge badge-gold"
                        }
                      >
                        {message.status}
                      </span>
                      {message.error && <span className="cell-sub">{message.error}</span>}
                      {message.providerId && <span className="cell-sub">id {message.providerId}</span>}
                    </td>
                    <td className="right">
                      {message.status === "FAILED" && (
                        <RecordAction action={resendSms} fields={{ id: message.id }} label="Retry" />
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="muted tiny" style={{ marginTop: "0.6rem" }}>
          <Send size={12} /> Messages leave from the centre's sent.dm sender. An SMS is queued only after sent.dm accepts it;
          refusals keep the provider's reason above.
        </p>
      </section>
    </div>
  );
}
