import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, Camera, ClipboardList, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import ActionForm from "@/components/ActionForm";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import { submitEnrollment } from "@/app/actions/enrollment";
import { formatDate } from "@/lib/format";
import { getLocale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recruit enrolment · Police Training Centre, Akola",
  description: "नवीन प्रशिक्षणार्थी नोंदणी — recruit self-enrolment for Police Training Centre, Akola.",
};

const DISTRICTS = [
  "Ahmednagar", "Akola", "Amravati", "Beed", "Bhandara", "Buldhana", "Chandrapur",
  "Chhatrapati Sambhajinagar", "Dhule", "Dharashiv", "Gadchiroli", "Gondia", "Hingoli",
  "Jalgaon", "Jalna", "Kolhapur", "Latur", "Mumbai City", "Mumbai Suburban", "Nagpur",
  "Nanded", "Nandurbar", "Nashik", "Palghar", "Parbhani", "Pune", "Raigad", "Ratnagiri",
  "Sangli", "Satara", "Sindhudurg", "Solapur", "Thane", "Wardha", "Washim", "Yavatmal",
];

export default async function EnrollPage() {
  const locale = await getLocale();
  const batches = await prisma.batch.findMany({
    where: { status: "ACTIVE" },
    orderBy: { startDate: "asc" },
    select: { id: true, code: true, number: true, name: true, startDate: true, endDate: true },
  });

  return (
    <main className="public-board enroll-board">
      <header className="public-head">
        <div className="public-head-top">
          <span className="kicker">Maharashtra Police · Training Directorate</span>
          <LocaleSwitcher locale={locale} />
        </div>
        <h1>Police Training Centre, Akola</h1>
        <p className="muted">पोलीस प्रशिक्षण केंद्र, अकोला</p>
      </header>

      <div className="enroll-intro">
        <div>
          <h2>नवीन प्रशिक्षणार्थी नोंदणी</h2>
          <p className="h2-en">Recruit enrolment</p>
          <p className="small muted">
            कृपया आपली माहिती अचूक भरा. नोंदणीनंतर तुम्हाला एक संदर्भ क्रमांक मिळेल.
            <br />
            Fill in the details exactly as they appear on your official documents. Your application is
            verified by the centre office before admission; nothing you submit here makes you a recruit
            on its own.
          </p>
        </div>
        <Link href="/login" className="btn btn-outline btn-sm">
          <ArrowLeft size={13} /> Sign in
        </Link>
      </div>

      <div className="alert alert-info">
        <ShieldCheck size={16} /> This is the only enrolment form for cadets. Your sign-in is created as
        soon as you submit it: username is your batch number and chest number (batch 70, chest 1 is{" "}
        <code>70-1</code>), and the password is the mobile number you enter below.
      </div>

      <ActionForm action={submitEnrollment} submitLabel="Submit registration / नोंदणी पूर्ण करा">
        {/* Honeypot: invisible to people, filled only by scripts. */}
        <div className="hp-field" aria-hidden="true">
          <label htmlFor="website">Website</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>

        <section className="card">
          <h3 className="enroll-section-title">Photo / फोटो</h3>
          <div className="enroll-photo">
            <Camera size={22} />
            <div>
              <label className="btn btn-outline btn-sm" htmlFor="photo">
                Take or upload photo / फोटो काढा किंवा अपलोड करा
              </label>
              <input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" capture="user" className="sr-only" />
              <p className="tiny muted">JPEG, PNG or WebP · up to 2 MB · a recent passport-style photograph.</p>
            </div>
          </div>
        </section>

        <section className="card">
          <h3 className="enroll-section-title">
            Police / official details <span className="muted">— पोलीस / अधिकृत माहिती</span>
          </h3>
          <div className="row-3">
            <div className="field">
              <label>
                Chest number / छाती क्रमांक <span className="req">*</span>
              </label>
              <input name="chestNo" className="input" required inputMode="numeric" placeholder="42" />
            </div>
            <div className="field">
              <label>Date of birth / जन्मदिनांक <span className="req">*</span></label>
              <input name="dateOfBirth" type="date" className="input" required />
            </div>
            <div className="field">
              <label>
                Training batch / प्रशिक्षण बॅच <span className="req">*</span>
              </label>
              <select name="preferredBatchId" className="select" required defaultValue="">
                <option value="" disabled>
                  Select batch / बॅच निवडा
                </option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.number ? `Batch ${batch.number}` : batch.code} — {batch.name} (
                    {formatDate(batch.startDate)} – {formatDate(batch.endDate)})
                  </option>
                ))}
              </select>
              <p className="tiny muted">
                Your username will be {batches[0]?.number ?? "batch"}-your chest number.
              </p>
            </div>
          </div>
          <div className="row-3">
            <div className="field">
              <label>Appointment category / नियुक्ती प्रवर्ग</label>
              <select name="appointmentCategory" className="select" defaultValue="">
                <option value="">Select / निवडा</option>
                <option value="GENERAL">General</option>
                <option value="DRIVER">Driver</option>
                <option value="BANDSMAN">Bandsman</option>
              </select>
            </div>
            <div className="field">
              <label>Appointment type / नियुक्ती प्रकार</label>
              <select name="appointmentType" className="select" defaultValue="">
                <option value="">Select / निवडा</option>
                <option value="GENERAL">General</option>
                <option value="POLICE_BOY">Police Boy</option>
                <option value="COMPASSIONATE">Compassionate</option>
                <option value="DHARANGRASHTA">Dharangrastha / Purgrastha</option>
                <option value="SPORTSMAN">Sportsman</option>
                <option value="EX_SERVICEMAN">Ex-Serviceman</option>
                <option value="HOMEGUARD">Homeguard</option>
              </select>
            </div>
            <div className="field">
              <label>
                Unit / घटक <span className="req">*</span>
              </label>
              <input name="unit" className="input" required placeholder="e.g. SRPF Gr. 12, Akola" />
            </div>
          </div>
          <div className="field">
            <label>Squad number (if notified) / स्क्वाड क्रमांक</label>
            <input name="squadName" className="input" placeholder="e.g. A" />
          </div>
        </section>

        <section className="card">
          <h3 className="enroll-section-title">
            Personal information <span className="muted">— वैयक्तिक माहिती</span>
          </h3>
          <div className="row-2">
            <div className="field">
              <label>
                Full name / पूर्ण नाव <span className="req">*</span>
              </label>
              <input name="fullName" className="input" required placeholder="SURNAME FIRSTNAME FATHERNAME" />
            </div>
            <div className="field">
              <label>Sex / लिंग <span className="req">*</span></label>
              <select name="gender" className="select" required defaultValue="">
                <option value="" disabled>
                  Select / निवडा
                </option>
                <option value="MALE">Male / पुरुष</option>
                <option value="FEMALE">Female / स्त्री</option>
                <option value="TRANSGENDER">Transgender / तृतीयपंथी</option>
              </select>
            </div>
          </div>
          <div className="row-3">
            <div className="field">
              <label>Religion / धर्म</label>
              <select name="religion" className="select" defaultValue="">
                <option value="">Select / निवडा</option>
                {["Hindu", "Muslim", "Buddhist", "Christian", "Sikh", "Jain", "Parsi", "Other"].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Caste / जात</label>
              <input name="caste" className="input" />
            </div>
            <div className="field">
              <label>Category / प्रवर्ग</label>
              <select name="category" className="select" defaultValue="">
                <option value="">Select / निवडा</option>
                {["OPEN", "OBC", "SC", "ST", "VJ/NT", "SBC", "EWS"].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label>
              Marital status / वैवाहिक स्थिती <span className="req">*</span>
            </label>
            <select name="maritalStatus" className="select" required defaultValue="">
              <option value="" disabled>
                Select / निवडा
              </option>
              <option value="SINGLE">Single / अविवाहित</option>
              <option value="MARRIED">Married / विवाहित</option>
              <option value="DIVORCED">Divorced / घटस्फोटीत</option>
            </select>
          </div>
        </section>

        <section className="card">
          <h3 className="enroll-section-title">
            Contact &amp; address <span className="muted">— संपर्क आणि पत्ता</span>
          </h3>
          <p className="tiny muted" style={{ marginBottom: "0.6rem" }}>
            The mobile number below becomes your password. Enter a number you will keep using.
          </p>
          <div className="row-3">
            <div className="field">
              <label>
                Mobile number / मोबाईल क्रमांक <span className="req">*</span>
              </label>
              <input name="mobile" className="input" required inputMode="numeric" maxLength={10} placeholder="10 digits" />
            </div>
            <div className="field">
              <label>WhatsApp number / व्हॉट्सॲप नंबर</label>
              <input name="whatsapp" className="input" inputMode="numeric" maxLength={10} />
            </div>
            <div className="field">
              <label>
                Home district / मूळ जिल्हा <span className="req">*</span>
              </label>
              <select name="district" className="select" required defaultValue="">
                <option value="" disabled>
                  Select district / जिल्हा निवडा
                </option>
                {DISTRICTS.map((district) => (
                  <option key={district} value={district}>
                    {district}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="row-3">
            <div className="field">
              <label>Taluka / तालुका</label>
              <input name="taluka" className="input" />
            </div>
            <div className="field">
              <label>Pincode / पिन कोड</label>
              <input name="pincode" className="input" inputMode="numeric" maxLength={6} />
            </div>
            <div className="field">
              <label>Nearest police station / जवळचे पोलीस स्टेशन</label>
              <input name="policeStation" className="input" />
            </div>
          </div>
          <div className="field">
            <label>Address / पत्ता</label>
            <textarea name="address" className="textarea" rows={2} placeholder="House, street, village / town" />
          </div>
        </section>

        <section className="card">
          <h3 className="enroll-section-title">
            Physical &amp; educational details <span className="muted">— शारीरिक आणि शैक्षणिक माहिती</span>
          </h3>
          <div className="row-3">
            <div className="field">
              <label>
                Education / शिक्षण <span className="req">*</span>
              </label>
              <input name="education" className="input" required placeholder="e.g. B.A., 12th" />
            </div>
            <div className="field">
              <label>Blood group / रक्तगट</label>
              <select name="bloodGroup" className="select" defaultValue="">
                <option value="">Unknown / माहिती नाही</option>
                {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>
                Height (cm) / उंची <span className="req">*</span>
              </label>
              <input name="heightCm" type="number" min={140} max={215} className="input" required placeholder="170" />
            </div>
          </div>
          <div className="row-2">
            <div className="field">
              <label>
                Weight (kg) / वजन <span className="req">*</span>
              </label>
              <input name="weightKg" type="number" min={35} max={140} step="0.1" className="input" required placeholder="65" />
            </div>
            <div className="field" style={{ display: "flex", alignItems: "flex-end" }}>
              <p className="tiny muted">
                <ClipboardList size={13} /> Carry original documents (education, caste, domicile, medical)
                to the centre for verification. Applications with false particulars are rejected.
              </p>
            </div>
          </div>
        </section>
      </ActionForm>

      <footer className="public-foot">
        <p className="tiny muted">
          Police Training Centre, Akola · Gadanki, Old City, Akola 444002 · Maharashtra Police. Enrolment
          submissions are logged; do not submit another application for the same person.
        </p>
      </footer>
    </main>
  );
}
