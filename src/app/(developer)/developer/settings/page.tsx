import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { saveApplicationSettings } from "@/app/actions/developer";
import { PageHeader } from "@/components/ui";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";

export default async function DeveloperSettingsPage() {
  await requireUser();
  const settings = await getSettings();

  return (
    <div>
      <PageHeader
        kicker="Developer console · Vendor access"
        title="Application settings"
        description="These values are read by the running application: the institution name and address appear in the portal header, and the licence defaults prefill the issuing form. Nothing here needs a restart."
      />

      <ActionForm action={saveApplicationSettings} submitLabel="Save settings" resetOnSuccess={false}>
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>Institution identity</h2>
          <div className="row-2">
            <div className="field">
              <label>
                Institution name — English <span className="req">*</span>
              </label>
              <input
                name="institution.name.en"
                className="input"
                required
                defaultValue={settings["institution.name.en"]}
              />
            </div>
            <div className="field">
              <label>
                Institution name — Marathi <span className="req">*</span>
              </label>
              <input
                name="institution.name.mr"
                className="input"
                required
                lang="mr"
                defaultValue={settings["institution.name.mr"]}
              />
            </div>
          </div>
          <div className="row-2">
            <div className="field">
              <label>Address — English</label>
              <textarea
                name="institution.address.en"
                className="textarea"
                rows={2}
                defaultValue={settings["institution.address.en"]}
              />
            </div>
            <div className="field">
              <label>Address — Marathi</label>
              <textarea
                name="institution.address.mr"
                className="textarea"
                rows={2}
                lang="mr"
                defaultValue={settings["institution.address.mr"]}
              />
            </div>
          </div>
          <div className="row-2">
            <div className="field">
              <label>Institution email</label>
              <input
                name="institution.email"
                type="email"
                className="input"
                defaultValue={settings["institution.email"]}
              />
            </div>
            <div className="field">
              <label>Institution phone</label>
              <input name="institution.phone" className="input" defaultValue={settings["institution.phone"]} />
            </div>
          </div>
        </section>

        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.35rem" }}>Vendor &amp; support</h2>
          <p className="muted small" style={{ marginBottom: "0.7rem" }}>
            Shown to the customer on the licence screen, so a renewal request goes to the right place.
          </p>
          <div className="row-2">
            <div className="field">
              <label>Support name</label>
              <input name="vendor.name" className="input" defaultValue={settings["vendor.name"]} />
            </div>
            <div className="field">
              <label>Support email</label>
              <input name="vendor.email" type="email" className="input" defaultValue={settings["vendor.email"]} />
            </div>
          </div>
          <div className="field">
            <label>Support phone</label>
            <input name="vendor.phone" className="input" defaultValue={settings["vendor.phone"]} />
          </div>
        </section>

        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.35rem" }}>Licence defaults</h2>
          <p className="muted small" style={{ marginBottom: "0.7rem" }}>
            Used to prefill the issuing form. Each key is still signed for an explicit term.
          </p>
          <div className="row-2">
            <div className="field">
              <label>Default plan label</label>
              <input name="licence.planLabel" className="input" defaultValue={settings["licence.planLabel"]} />
            </div>
            <div className="field">
              <label>Default term (days)</label>
              <input
                name="licence.defaultDays"
                type="number"
                className="input"
                min={1}
                max={3650}
                step={1}
                defaultValue={settings["licence.defaultDays"]}
              />
              <p className="tiny muted">365 = one annual term.</p>
            </div>
          </div>
        </section>
      </ActionForm>
    </div>
  );
}
