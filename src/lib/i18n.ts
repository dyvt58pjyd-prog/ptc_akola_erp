import { cookies } from "next/headers";
import { cache } from "react";

/** Interface languages. Marathi is the working language of the centre; English stays available. */
export type Locale = "en" | "mr";

export const LOCALE_COOKIE = "ptc_locale";

export const LOCALES: { code: Locale; label: string; short: string; lang: string }[] = [
  { code: "en", label: "English", short: "EN", lang: "en" },
  { code: "mr", label: "मराठी", short: "मराठी", lang: "mr" },
];

/** Resolved once per request so many components can ask without repeating the cookie read. */
export const getLocale = cache(async (): Promise<Locale> => {
  const store = await cookies();
  return store.get(LOCALE_COOKIE)?.value === "mr" ? "mr" : "en";
});

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "mr";
}

/**
 * Marathi strings keyed by the exact English interface string. Components look up the
 * English text they were given, so a page keeps working (in English) if a phrase is
 * added later without a translation.
 */
const MR: Record<string, string> = {
  /* ---------------------------------------------------------------- shell */
  "PTC Akola ERP": "पीटीसी अकोला ईआरपी",
  "Training & Administration": "प्रशिक्षण व प्रशासन",
  "Police Training Centre, Akola": "पोलीस प्रशिक्षण केंद्र, अकोला",
  "Gadanki, Old City · Akola 444002 · Maharashtra Police":
    "गडनकी, जुने शहर · अकोला ४४४००२ · महाराष्ट्र पोलीस",
  "Sign out": "बाहेर पडा",
  "Open menu": "मेनू उघडा",
  "Close menu": "मेनू बंद करा",
  "No role": "भूमिका नाही",
  "Language": "भाषा",
  "Command centre": "आदेश केंद्र",
  "Trainee portal": "प्रशिक्षणार्थी पोर्टल",
  "Skip to content": "मुख्य मजकुराकडे जा",

  /* ------------------------------------------------------------- nav groups */
  Overview: "आढावा",
  Cadets: "प्रशिक्षणार्थी",
  Training: "प्रशिक्षण",
  Academics: "शैक्षणिक",
  Establishment: "आस्थापना",
  Welfare: "कल्याण",
  Communication: "संवाद",
  System: "प्रणाली",

  /* ---------------------------------------------------------------- nav items */
  Command: "आदेश केंद्र",
  Trainees: "प्रशिक्षणार्थी",
  "Cadet records": "प्रशिक्षणार्थी नोंदी",
  "Cadet attendance": "प्रशिक्षणार्थी हजेरी",
  "Cadet leave": "प्रशिक्षणार्थी रजा",
  "Cadet discipline": "प्रशिक्षणार्थी शिस्त",
  "Staff records": "कर्मचारी नोंदी",
  "Staff leave": "कर्मचारी रजा",
  "Staff discipline": "कर्मचारी शिस्त",
  Enrolments: "नोंदणी",
  "Batches & squads": "बॅच व स्क्वॉड",
  Attendance: "हजेरी",
  Leave: "रजा",
  "Gate passes": "गेट पास",
  "Gate pass": "गेट पास",
  Examinations: "परीक्षा",
  Fitness: "शारीरिक क्षमता",
  Staff: "कर्मचारी",
  "Staff registration": "कर्मचारी नोंदणी",
  "Security check": "सुरक्षा तपासणी",
  Answer: "उत्तर",
  Hostel: "वसतिगृह",
  Mess: "मेस",
  Medical: "वैद्यकीय",
  Discipline: "शिस्त",
  Stores: "भांडार",
  Vehicles: "वाहने",
  Finance: "अर्थ",
  Registers: "नोंदवह्या",
  Announcements: "सूचना",
  "SMS alerts": "एसएमएस सूचना",
  "Access control": "प्रवेश नियंत्रण",
  "Audit trail": "लेखापरीक्षण नोंद",
  "Licence & renewal": "परवाना व नूतनीकरण",
  "Developer console": "विकसक कन्सोल",
  "Console overview": "कन्सोल आढावा",
  "Licence issuing": "परवाना जारी करणे",
  "Application settings": "अनुप्रयोग सेटिंग्ज",
  "ERP dashboard": "ईआरपी डॅशबोर्ड",
  "Developer": "विकसक",
  "Renew licence": "परवाना नूतनीकरण करा",
  "Back to dashboard": "डॅशबोर्डवर परत",

  /* ------------------------------------------------------------ nav (cadet) */
  "My attendance": "माझी हजेरी",
  "Leave & outpass": "रजा व गेट पास",
  "My results": "माझे निकाल",

  /* ----------------------------------------------------------------- login */
  "Maharashtra Police · Training Directorate": "महाराष्ट्र पोलीस · प्रशिक्षण संचालनालय",
  "Centralised training and administration ERP. Every department, register, approval and report in one place — governed by role, recorded in the audit trail.":
    "केंद्रीकृत प्रशिक्षण व प्रशासन प्रणाली. प्रत्येक विभाग, नोंदवही, मंजुरी व अहवाल एकाच ठिकाणी — भूमिकेनुसार नियंत्रित आणि लेखापरीक्षण नोंदीसह.",
  "Server-side authorisation on every action": "प्रत्येक कृतीसाठी सर्व्हरवर अधिकृतता तपासणी",
  "Append-only audit of every change": "प्रत्येक बदलाची कायमस्वरूपी लेखापरीक्षण नोंद",
  "Sign in": "प्रवेश करा",
  "Authorised personnel only. Activity on this portal is recorded.":
    "केवळ अधिकृत कर्मचाऱ्यांसाठी. या पोर्टलवरील प्रत्येक क्रिया नोंदवली जाते.",
  "New cadet? The enrolment form is here.": "नवीन प्रशिक्षणार्थी? नोंदणी फॉर्म येथे आहे.",
  "Fill the public enrolment form to apply. Your batch-chest username and mobile-number password are generated the moment you submit it.":
    "अर्जासाठी सार्वजनिक नोंदणी फॉर्म भरा. अर्ज सादर केल्याक्षणी तुमचे बॅच-छाती क्रमांकाचे वापरकर्तानाव आणि मोबाईल क्रमांकाचा पासवर्ड तयार होतो.",
  "Open enrolment form / नोंदणी फॉर्म": "नोंदणी फॉर्म उघडा",
  "Demo accounts — one per role": "चाचणी खाती — प्रत्येक भूमिकेसाठी एक",
  Username: "वापरकर्तानाव",
  Password: "पासवर्ड",
  "e.g. principal or admission number": "उदा. principal किंवा प्रवेश क्रमांक",
  "Signing in…": "प्रवेश होत आहे…",
  "Enter your username and password": "तुमचे वापरकर्तानाव व पासवर्ड भरा",

  /* ------------------------------------------------------------ page titles */
  "Trainee register": "प्रशिक्षणार्थी नोंदवही",
  "Enrolment applications": "नोंदणी अर्ज",
  "Batches and squads": "बॅच आणि स्क्वॉड",
  "Daily attendance": "दैनिक हजेरी",
  "Leave register": "रजा नोंदवही",
  "Gate pass register": "गेट पास नोंदवही",
  "My gate passes": "माझे गेट पास",
  "All gate passes": "सर्व गेट पास",
  "No gate pass has been issued to you.": "तुम्हाला अद्याप गेट पास दिलेला नाही.",
  "Pass number": "पास क्रमांक",
  "Valid window": "वैध कालावधी",
  "Issued by": "जारी करणारे",
  "Expires": "कालबाह्य होण्याची वेळ",
  "Print": "छपाई",
  "Active passes": "वैध पास",
  "Expired passes": "कालबाह्य पास",
  "Revoked passes": "रद्द पास",
  "Passes on record": "एकूण नोंदी",
  "Issue a gate pass": "गेट पास काढा",
  "Issue gate pass": "गेट पास काढा",
  "A gate pass is issued by the Principal or Vice Principal. Apply for leave separately; the pass is generated for the journey out of the centre.":
    "गेट पास प्राचार्य किंवा उपप्राचार्य जारी करतात. रजेसाठी स्वतंत्र अर्ज करा; केंद्राबाहेर जाण्यासाठी हा पास काढला जातो.",
  "Assessments and results": "मूल्यांकने आणि निकाल",
  "Fitness assessments": "शारीरिक क्षमता चाचण्या",
  "Staff & establishment": "कर्मचारी व आस्थापना",
  "Hostel management": "वसतिगृह व्यवस्थापन",
  "Mess menu and headcount": "मेस मेनू व संख्या",
  "Medical records": "वैद्यकीय अभिलेख",
  "Disciplinary cases": "शिस्तभंगाची प्रकरणे",
  "Stores and stock register": "भांडार व साठा नोंदवही",
  "Vehicle register": "वाहन नोंदवही",
  "Budget and expenditure": "अर्थसंकल्प व खर्च",
  "Inward & outward register": "आवक व जावक नोंदवही",
  "Accounts and permissions": "खाती आणि परवानग्या",
  "Leave and gate outpass": "रजा व गेट पास",
  "My examination results": "माझे परीक्षा निकाल",

  /* --------------------------------------------------------------- kickers */
  "Module A · Admissions": "विभाग अ · प्रवेश",
  "Module A · Access control": "विभाग अ · प्रवेश नियंत्रण",
  "Module A · Audit": "विभाग अ · लेखापरीक्षण",
  "Module B · Personnel": "विभाग ब · मनुष्यबळ",
  "Module C · Training": "विभाग क · प्रशिक्षण",
  "Module C · Examinations": "विभाग क · परीक्षा",
  "Module D · Attendance": "विभाग ड · हजेरी",
  "Module D · Discipline (restricted)": "विभाग ड · शिस्त (मर्यादित)",
  "Module E · Establishment": "विभाग इ · आस्थापना",
  "Module F · Physical training": "विभाग फ · शारीरिक प्रशिक्षण",
  "Module G · Leave": "विभाग ग · रजा",
  "Module G · Outpass": "विभाग ग · गेट पास",
  "Module H · Accommodation": "विभाग ह · निवास",
  "Module H · Hostel & mess": "विभाग ह · वसतिगृह व मेस",
  "Module J · Stores": "विभाग ज · भांडार",
  "Module M · Medical (restricted)": "विभाग म · वैद्यकीय (मर्यादित)",
  "Module N · Communication": "विभाग न · संवाद",
  "Module O · Communication": "विभाग ओ · संवाद",
  "Module R · Record room": "विभाग र · अभिलेख कक्ष",
  "Module V · Transport": "विभाग व · वाहतूक",
  "Module $ · Finance": "विभाग अर्थ · अर्थ",

  /* ---------------------------------------------------------- descriptions */
  "Trainees are known by their chest number on parade and in the lines, so it leads every record. Chest numbers are unique within a batch; admission numbers are unique and immutable.":
    "परेड आणि वसतिगृहात प्रशिक्षणार्थी छाती क्रमांकाने ओळखले जातात, म्हणून प्रत्येक नोंदीत तो पहिला येतो. बॅचमध्ये छाती क्रमांक वेगळा असतो; प्रवेश क्रमांक कायमस्वरूपी व अपरिवर्तनीय असतो.",
  "Every cadet joins through the public enrolment form, which also creates the batch-chest sign-in. Admit applicants here; the Principal and Vice Principal can open any cadet profile directly.":
    "प्रत्येक प्रशिक्षणार्थी सार्वजनिक नोंदणी फॉर्मद्वारे प्रवेश घेतो; त्यातूनच बॅच-छाती क्रमांकाचे लॉगिन तयार होते. अर्ज येथे मंजूर करा; प्राचार्य व उपप्राचार्य कोणत्याही प्रशिक्षणार्थ्याची प्रोफाइल थेट उघडू शकतात.",
  "A batch is the training unit; squads divide it for drill and supervision. Instructors see only the batches assigned to them.":
    "बॅच हे प्रशिक्षणाचे एकक आहे; ड्रिल व देखरेखीसाठी स्क्वॉडमध्ये विभागणी होते. प्रशिक्षकांना केवळ नेमलेल्या बॅच दिसतात.",
  "One record per trainee, per date, per session. Past dates require the correction capability and every correction is audited with a reason.":
    "प्रत्येक प्रशिक्षणार्थी, दिनांक व सत्रासाठी एक नोंद. मागील दिनांकाची दुरुस्ती करण्यासाठी विशेष परवानगी आवश्यक असते आणि प्रत्येक दुरुस्ती कारणासह नोंदवली जाते.",
  "Applications for trainees and staff with an auditable decision. Cadet leave is sanctioned by the Principal or Vice Principal; approving it writes the attendance register for every day of the period.":
    "प्रशिक्षणार्थी व कर्मचाऱ्यांचे अर्ज आणि लेखापरीक्षणयोग्य निर्णय. प्रशिक्षणार्थ्यांची रजा प्राचार्य किंवा उपप्राचार्य मंजूर करतात; रजा मंजूर झाल्यावर त्या संपूर्ण कालावधीची हजेरी नोंदवही आपोआप भरली जाते.",
  "Gate passes are issued independently of leave, by the Principal or Vice Principal only. A pass expires by itself at its return time and stays in this register as a record.":
    "गेट पास रजेपासून स्वतंत्रपणे, केवळ प्राचार्य किंवा उपप्राचार्य जारी करतात. परतीच्या वेळेनंतर पास स्वतः कालबाह्य होतो आणि नोंद म्हणून या नोंदवहीत राहतो.",
  "Every gate pass issued to you, including expired and revoked ones. The pass is issued by the Principal or Vice Principal and expires at its return time; print it for the main gate.":
    "तुम्हाला जारी केलेले प्रत्येक गेट पास, कालबाह्य व रद्द झालेलेही. पास प्राचार्य किंवा उपप्राचार्य जारी करतात आणि परतीच्या वेळी कालबाह्य होतो; मुख्य दरवाजासाठी छापून घ्या.",
  "Theory, practical, PT, drill and weapon assessments per batch. Marks are stored per assessment so results always reconcile with the entries.":
    "प्रत्येक बॅचसाठी सैद्धांतिक, प्रात्यक्षिक, शारीरिक, ड्रिल व शस्त्र मूल्यांकने. गुण प्रत्येक मूल्यांकनासाठी स्वतंत्र ठेवले जातात, त्यामुळे निकाल नोंदींशी जुळतात.",
  "Height, weight, endurance and strength tests with a pass/fail verdict. Individual results are visible to the trainee's instructors and the medical section.":
    "उंची, वजन, सहनशक्ती व ताकदीच्या चाचण्या — उत्तीर्ण/अनुत्तीर्ण निर्णयासह. वैयक्तिक निकाल प्रशिक्षणार्थ्याच्या प्रशिक्षकांना व वैद्यकीय विभागास दिसतात.",
  "The centre's team sheet, senior-most designation first — Principal, Deputy Principals, Inspectors, Sub-Inspectors, staff officers, instructors and ministerial staff. Staff without a login still appear here.":
    "केंद्राची कर्मचारी यादी — वरिष्ठ पदापासून प्राचार्य, उपप्राचार्य, निरीक्षक, उपनिरीक्षक, कर्मचारी अधिकारी, प्रशिक्षक व लिपिक. लॉगिन नसलेले कर्मचारीही येथे दिसतात.",
  "Blocks, rooms and beds with a single active occupant per bed. Vacating closes the allocation but keeps it in history.":
    "ब्लॉक, खोल्या व पलंग; प्रत्येक पलंगावर एकच रहिवासी. पलंग रिकामा केल्यावर नोंद बंद होते पण इतिहासात राहते.",
  "Rolling fourteen-day menu with the number of covers expected. Saving a menu for a date and meal that already exists replaces it.":
    "चौदा दिवसांचा फिरता मेनू आणि अपेक्षित जेवणांची संख्या. त्याच दिनांक व जेवणासाठी मेनू जतन केल्यास तो बदलला जातो.",
  "Confidential clinical records. Access is limited to the medical section and the Principal, and every entry is audited.":
    "गोपनीय वैद्यकीय अभिलेख. प्रवेश केवळ वैद्यकीय विभाग व प्राचार्यांना; प्रत्येक नोंद लेखापरीक्षित होते.",
  "Case register with a numbered file per incident, enquiry status and recorded outcome. Only the Principal and administrative officer may open or close a case.":
    "प्रत्येक घटनेसाठी क्रमांकित फाइल, चौकशीची स्थिती व नोंदवलेला निर्णय. प्रकरण केवळ प्राचार्य व प्रशासकीय अधिकारी उघडू किंवा बंद करू शकतात.",
  "Every quantity change is an appended ledger entry. Balances are derived, never typed over, so each figure can be reconstructed from its movements.":
    "प्रत्येक संख्येतील बदल स्वतंत्र नोंद म्हणून जोडला जातो. शिल्लक गणनेतून येते, टाइप केली जात नाही, त्यामुळे प्रत्येक आकडा नोंदींवरून तपासता येतो.",
  "Fleet particulars, driver details, insurance and fitness validity, and fuel consumption against the odometer.":
    "वाहनांची माहिती, चालक, विमा व फिटनेस वैधता, आणि ओडोमीटरनुसार इंधन वापर.",
  "Head-wise allocations, committed expenditure and a two-stage approval trail. Nothing is deleted: rejected and paid vouchers remain in the register.":
    "शीर्षनिहाय तरतुदी, वचनबद्ध खर्च व दोन टप्प्यांतील मंजुरी. काहीही हटवले जात नाही: नामंजूर व अदा केलेली व्हाउचर नोंदवहीत राहतात.",
  "Every dak received or despatched is numbered, dated and traceable. Numbers are unique across the institution.":
    "मिळालेले व पाठवलेले प्रत्येक पत्र क्रमांकित, दिनांकित व शोधण्यायोग्य. क्रमांक संपूर्ण संस्थेत वेगळे असतात.",
  "Internal notices by audience, plus a public board for notices that may be displayed outside the training centre.":
    "प्रेक्षकानुसार अंतर्गत सूचना, आणि केंद्राबाहेर लावण्यासाठी सार्वजनिक फलक.",
  "Send a service message to a recruit, a whole batch or a number given by the office. Every attempt is kept in the outbox with sent.dm's own message id, so what left the centre can always be accounted for.":
    "प्रशिक्षणार्थी, संपूर्ण बॅच किंवा कार्यालयाने दिलेल्या क्रमांकावर संदेश पाठवा. प्रत्येक प्रयत्न आउटबॉक्समध्ये ठेवला जातो, त्यामुळे पाठवलेला प्रत्येक संदेश तपासता येतो.",
  "Every account holds named capabilities through a role, at an explicit scope. Grants and revocations are written to the audit trail.":
    "प्रत्येक खात्याला भूमिकेद्वारे नामनिर्देशित क्षमता व निश्चित कक्षा असते. दिलेल्या व काढलेल्या परवानग्या लेखापरीक्षणात नोंदवल्या जातात.",
  "Append-only record of every mutation, approval, permission change and sensitive action. No update or delete path exists for these rows in the application.":
    "प्रत्येक बदल, मंजुरी, परवानगी बदल व संवेदनशील कृतीची फक्त-जोडली जाणारी नोंद. या नोंदी बदलण्याचा किंवा हटवण्याचा मार्ग या प्रणालीत नाही.",
  "Submit your own leave application here. The Principal or Vice Principal sanctions cadet leave. A gate pass for the journey out of the centre is issued separately by the same office.":
    "तुमचा रजेचा अर्ज येथे सादर करा. प्रशिक्षणार्थ्यांची रजा प्राचार्य किंवा उपप्राचार्य मंजूर करतात. केंद्राबाहेर जाण्याचा गेट पास त्याच कार्यालयाकडून स्वतंत्रपणे दिला जातो.",
  "Your own register, session by session. Corrections are made by the instructors through the office; nothing here can be edited from this portal.":
    "तुमची स्वतःची नोंदवही, सत्रानुसार. दुरुस्ती प्रशिक्षक कार्यालयामार्फत करतात; या पोर्टलवरून काहीही बदलता येत नाही.",
  "Marks entered by your instructors against each assessment. An assessment appears here as soon as your marks are recorded.":
    "तुमच्या प्रशिक्षकांनी प्रत्येक मूल्यांकनासाठी नोंदवलेले गुण. गुण नोंदवताच मूल्यांकन येथे दिसते.",

  /* ------------------------------------------------------------ stat labels */
  "Trainees in training": "प्रशिक्षणातील प्रशिक्षणार्थी",
  "Active staff": "कार्यरत कर्मचारी",
  "Leave to decide": "निर्णयाची रजा",
  "Attendance today": "आजची हजेरी",
  "Hostel occupancy": "वसतिगृह भरलेले",
  "Below minimum stock": "किमान साठ्यापेक्षा कमी",
  "Vouchers to sanction": "मंजुरीची व्हाउचर",
  "Enrolments to review": "तपासणीचे नोंदणी अर्ज",
  Pending: "प्रलंबित",
  Approved: "मंजूर",
  Rejected: "नामंजूर",
  Absences: "अनुपस्थिती",
  "Latest result": "अलीकडील निकाल",
  Assessments: "मूल्यांकने",
  "Marks recorded": "नोंदवलेले गुण",
  "Pass rate": "उत्तीर्णता दर",
  Items: "वस्तू",
  "Units in stock": "साठ्यातील नग",
  "Below minimum": "किमानपेक्षा कमी",
  Batches: "बॅच",
  "Trainees on strength": "एकूण प्रशिक्षणार्थी",
  Squads: "स्क्वॉड",

  /* ------------------------------------------------------------- dashboard */
  "Good day": "नमस्कार",
  "Institution-wide view of strength, attendance, approvals, accommodation and stores.":
    "संस्थेची संपूर्ण स्थिती — संख्या, हजेरी, मंजुरी, निवास व भांडार.",
  "Your view is limited to the batches assigned to you.":
    "तुमचे दृश्य केवळ तुम्हाला नेमलेल्या बॅचपुरते मर्यादित आहे.",
  "All active batches": "सर्व सक्रिय बॅच",
  "Serving officers and instructors": "कार्यरत अधिकारी व प्रशिक्षक",
  "Applications awaiting you": "तुमच्या निर्णयाची प्रतीक्षा",
  "Items needing replenishment": "पुनर्भरण आवश्यक वस्तू",
  "Awaiting your approval": "तुमच्या मंजुरीची प्रतीक्षा",
  "Public applications": "सार्वजनिक अर्ज",
  "Your work": "तुमचे काम",
  "The tasks this account is authorised to perform — not the whole institution's work.":
    "हे खाते जी कामे करण्यास अधिकृत आहे तेवढीच — संपूर्ण संस्थेचे काम नाही.",
  "Approvals inbox": "मंजुरीचे इनबॉक्स",
  "Oldest pending applications first.": "सर्वात जुने प्रलंबित अर्ज आधी.",
  "No leave applications are waiting for a decision.": "निर्णयाची प्रतीक्षा असलेला रजा अर्ज नाही.",
  Applicant: "अर्जदार",
  Type: "प्रकार",
  Period: "कालावधी",
  Days: "दिवस",
  "Access summary": "प्रवेशाचा सारांश",
  "What this account may do.": "हे खाते काय करू शकते.",
  Manage: "व्यवस्थापन",
  Roles: "भूमिका",
  "Capabilities held": "अधिकृत क्षमता",
  "Batch scope": "बॅच कक्षा",
  Session: "सत्र",
  "All batches": "सर्व बॅच",
  "Latest notices for the centre.": "केंद्राच्या अलीकडील सूचना.",
  "All notices": "सर्व सूचना",
  "Service alerts": "सेवा सूचना",
  "Items that need a decision or renewal.": "निर्णय किंवा नूतनीकरण आवश्यक बाबी.",
  "Recent activity": "अलीकडील क्रिया",
  "Newest first, from the append-only audit trail.": "सर्वात नवीन आधी, कायमस्वरूपी नोंदीतून.",
  "Full trail": "संपूर्ण नोंद",
  When: "केव्हा",
  Actor: "कर्ता",
  Action: "क्रिया",
  Summary: "सारांश",
  "No activity recorded yet.": "अद्याप कोणतीही क्रिया नोंदवलेली नाही.",

  /* ------------------------------------------------------------------ cadet */
  "My record": "माझी नोंद",
  "No photo": "फोटो नाही",
  "Photo from your enrolment form.": "तुमच्या नोंदणी फॉर्ममधील फोटो.",
  "Chest number": "छाती क्रमांक",
  "Admission number": "प्रवेश क्रमांक",
  Batch: "बॅच",
  Squad: "स्क्वॉड",
  "Date of birth": "जन्मदिनांक",
  "Blood group": "रक्तगट",
  Mobile: "मोबाइल",
  "Home district": "मूळ जिल्हा",
  "Joining date": "रुजू दिनांक",
  Education: "शिक्षण",
  "My leave and outpass": "माझी रजा व गेट पास",
  "My leave": "माझी रजा",
  "Apply online and track the decision of the approving authority.":
    "ऑनलाइन अर्ज करा आणि मंजूर अधिकाऱ्याच्या निर्णयाचा मागोवा घ्या.",
  Apply: "अर्ज करा",
  "No applications yet.": "अद्याप अर्ज नाही.",
  Status: "स्थिती",
  "Notice board": "सूचना फलक",
  "No notices for you right now.": "सध्या तुमच्यासाठी सूचना नाही.",
  "My leave and outpass applications": "माझे रजा व गेट पास अर्ज",
  "New application": "नवीन अर्ज",
  "Submit application": "अर्ज सादर करा",
  Present: "उपस्थित",
  Absent: "अनुपस्थित",

  /* --------------------------------------------------------------- enrolment */
  "Recruit enrolment": "नवीन प्रशिक्षणार्थी नोंदणी",
  "This is the only enrolment form for cadets. Your sign-in is created as soon as you submit it: username is your batch number and chest number (batch 70, chest 1 is":
    "प्रशिक्षणार्थींसाठी हा एकमेव नोंदणी फॉर्म आहे. अर्ज सादर करताच तुमचे लॉगिन तयार होते: वापरकर्तानाव बॅच क्रमांक आणि छाती क्रमांक असते (बॅच ७०, छाती १ म्हणजे",
  "), and the password is the mobile number you enter below.": "), आणि पासवर्ड खाली भरलेला मोबाईल क्रमांक असतो.",
  "JPEG, PNG or WebP · up to 2 MB · a recent passport-style photograph.":
    "JPEG, PNG किंवा WebP · २ MB पर्यंत · अलीकडील पासपोर्ट आकाराचा फोटो.",
  "Police / official details": "पोलीस / अधिकृत माहिती",
  "Personal information": "वैयक्तिक माहिती",
  Contact: "संपर्क",
  "The mobile number below becomes your password. Enter a number you will keep using.":
    "खालील मोबाईल क्रमांकच तुमचा पासवर्ड होईल. तुम्ही कायम वापरणारा क्रमांक भरा.",
  "Your username will be": "तुमचे वापरकर्तानाव असेल",
  "Application under review": "अर्ज पडताळणीत आहे",
  "Your registered mobile number": "तुमचा नोंदणीकृत मोबाईल क्रमांक",
  Reference: "संदर्भ क्रमांक",
  Submitted: "सादर केले",
  "Enrolment form": "नोंदणी फॉर्म",
  "Photo": "फोटो",

  /* ------------------------------------------------------------ role names */
  "Super Administrator": "अधीक्षक प्रशासक",
  Principal: "प्राचार्य",
  "Vice Principal": "उपप्राचार्य",
  "Administrative Officer": "प्रशासनिक अधिकारी",
  Instructor: "प्रशिक्षक",
  "Hostel Warden": "वसतिगृह अधीक्षक",
  Quartermaster: "भांडार अधिकारी",
  "Medical Officer": "वैद्यकीय अधिकारी",
  "Office Clerk": "कार्यालय लिपिक",
  Trainee: "प्रशिक्षणार्थी",
  "Auditor (read-only)": "लेखापरीक्षक (वाचन-मात्र)",
  Chest: "छाती",
  "No batch": "बॅच नाही",
  "No batch assigned": "बॅच नेमलेली नाही",
  "No batch allocated": "बॅच नेमलेली नाही",

  /* -------------------------------------------------------------- generic UI */
  Reset: "रीसेट",
  Previous: "मागील",
  Next: "पुढील",
  Search: "शोध",
  Save: "जतन करा",
  Cancel: "रद्द करा",
  "Access denied": "प्रवेश नाकारला",
  "Read only": "फक्त वाचन",
  "No records found": "कोणतीही नोंद सापडली नाही",
};

/** Translate an English interface string, falling back to the original text. */
export function phrase(locale: Locale, text: string): string;
export function phrase(locale: Locale, text: string | undefined): string | undefined;
export function phrase(locale: Locale, text: string | undefined): string | undefined {
  if (!text || locale !== "mr") return text;
  return MR[text] ?? text;
}

/** True when a Marathi rendering exists for this string. */
export function hasMarathi(text: string): boolean {
  return text in MR;
}

/**
 * Bilingual pair for navigation and headings: the chosen language first, the other
 * language underneath, so an officer can always match a Marathi label to the English
 * term used on registers and in training.
 */
export function bilingual(locale: Locale, text: string): { primary: string; secondary?: string } {
  const marathi = MR[text];
  if (!marathi) return { primary: text };
  return locale === "mr"
    ? { primary: marathi, secondary: text }
    : { primary: text, secondary: marathi };
}
