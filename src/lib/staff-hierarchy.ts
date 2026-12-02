/**
 * Establishment hierarchy for a Maharashtra Police training centre.
 *
 * The order below is the order the centre's team sheet is published in:
 * Principal, the two Deputy Principals, the Inspector rank, then the
 * Sub-Inspector rank, staff officers, instructors and the ministerial and
 * support posts. Staff are grouped by the tier their designation falls in, so
 * a free-text designation ("RPI", "Asst. Police Inspector", "PT Instructor")
 * still lands in the right place.
 */

export type StaffTier = {
  key: string;
  title: string;
  marathi: string;
  /** Canonical designations offered in the staff form, in this tier. */
  designations: string[];
  /** Lower-cased fragments used to place a free-text designation. Longest match wins. */
  match: string[];
};

export const STAFF_TIERS: StaffTier[] = [
  {
    key: "principal",
    title: "Principal",
    marathi: "प्राचार्य",
    designations: ["Principal"],
    match: ["principal", "प्राचार्य", "commandant"],
  },
  {
    key: "deputy-principal-admin",
    title: "Deputy Principal (Administration)",
    marathi: "उपप्राचार्य (प्रशासन)",
    designations: ["Deputy Principal (Administration)"],
    match: ["deputy principal (administration)", "deputy principal (admin", "deputy principal - admin", "उपप्राचार्य (प्रशासन"],
  },
  {
    key: "deputy-principal-training",
    title: "Deputy Principal (Training)",
    marathi: "उपप्राचार्य (प्रशिक्षण)",
    designations: ["Deputy Principal (Training)"],
    match: ["deputy principal (training)", "deputy principal (प्रशिक्षण", "deputy principal", "addl. principal", "additional principal"],
  },
  {
    key: "police-inspector",
    title: "Police Inspector",
    marathi: "पोलीस निरीक्षक",
    designations: ["Police Inspector"],
    match: ["police inspector", "पोलीस निरीक्षक"],
  },
  {
    key: "reserve-police-inspector",
    title: "Reserve Police Inspector",
    marathi: "राखीव पोलीस निरीक्षक",
    designations: ["Reserve Police Inspector"],
    match: ["reserve police inspector", "राखीव पोलीस निरीक्षक", "rpi"],
  },
  {
    key: "assistant-police-inspector",
    title: "Assistant Police Inspector",
    marathi: "सहाय्यक पोलीस निरीक्षक",
    designations: ["Assistant Police Inspector"],
    match: ["assistant police inspector", "asst. police inspector", "asst police inspector", "सहाय्यक पोलीस निरीक्षक", "api"],
  },
  {
    key: "police-sub-inspector",
    title: "Police Sub-Inspector",
    marathi: "पोलीस उपनिरीक्षक",
    designations: ["Police Sub-Inspector"],
    match: ["police sub-inspector", "police sub inspector", "sub-inspector", "sub inspector", "पोलीस उपनिरीक्षक", "psi"],
  },
  {
    key: "reserve-police-sub-inspector",
    title: "Reserve Police Sub-Inspector",
    marathi: "राखीव पोलीस उपनिरीक्षक",
    designations: ["Reserve Police Sub-Inspector"],
    match: ["reserve police sub-inspector", "reserve police sub inspector", "reserve psi", "राखीव पोलीस उपनिरीक्षक", "rpsi"],
  },
  {
    key: "law-director",
    title: "Law Director",
    marathi: "विधी निदेशक",
    designations: ["Law Director"],
    match: ["law director", "legal director", "विधी निदेशक"],
  },
  {
    key: "administrative-officer",
    title: "Administrative Officer",
    marathi: "प्रशासकीय अधिकारी",
    designations: ["Administrative Officer"],
    match: ["administrative officer", "admin officer", "प्रशासकीय अधिकारी"],
  },
  {
    key: "medical-officer",
    title: "Medical Officer",
    marathi: "वैद्यकीय अधिकारी",
    designations: ["Medical Officer"],
    match: ["medical officer", "medical", "वैद्यकीय"],
  },
  {
    key: "drill-instructor",
    title: "Drill Instructor",
    marathi: "ड्रिल प्रशिक्षक",
    designations: ["Drill Instructor"],
    match: ["drill instructor", "drill", "ड्रिल"],
  },
  {
    key: "physical-training-instructor",
    title: "Physical Training Instructor",
    marathi: "शारीरिक प्रशिक्षण प्रशिक्षक",
    designations: ["Physical Training Instructor"],
    match: ["physical training", "pt instructor", "physical", "शारीरिक"],
  },
  {
    key: "weapon-instructor",
    title: "Weapon Instructor",
    marathi: "शस्त्र प्रशिक्षक",
    designations: ["Weapon Instructor"],
    match: ["weapon", "arms instructor", "शस्त्र"],
  },
  {
    key: "law-instructor",
    title: "Law Instructor",
    marathi: "कायदा प्रशिक्षक",
    designations: ["Law Instructor"],
    match: ["law instructor", "कायदा"],
  },
  {
    key: "instructor",
    title: "Instructor (other subjects)",
    marathi: "इतर विषय प्रशिक्षक",
    designations: ["Instructor", "Computer Instructor", "Forensic Instructor", "Traffic Instructor", "Cyber Instructor"],
    match: ["instructor", "प्रशिक्षक"],
  },
  {
    key: "quartermaster",
    title: "Quartermaster",
    marathi: "भांडार अधिकारी",
    designations: ["Quartermaster"],
    match: ["quartermaster", "stores officer", "भांडार"],
  },
  {
    key: "head-clerk",
    title: "Head Clerk",
    marathi: "प्रमुख लिपिक",
    designations: ["Head Clerk"],
    match: ["head clerk", "senior clerk", "प्रमुख लिपिक"],
  },
  {
    key: "clerk",
    title: "Clerk / Ministerial Staff",
    marathi: "लिपिक",
    designations: ["Clerk", "Typist", "Stenographer", "Accountant"],
    match: ["clerk", "typist", "steno", "accountant", "लिपिक"],
  },
  {
    key: "store-keeper",
    title: "Store Keeper",
    marathi: "भांडारपाल",
    designations: ["Store Keeper"],
    match: ["store keeper", "storekeeper", "भांडारपाल"],
  },
  {
    key: "constable",
    title: "Constable / Support Staff",
    marathi: "पोलीस शिपाई व सहाय्यक कर्मचारी",
    designations: ["Police Constable", "Driver", "Cook", "Sweeper"],
    match: ["constable", "sepoy", "peon", "driver", "cook", "sweeper", "mt incharge", "शिपाई"],
  },
];

export const OTHER_TIER: StaffTier = {
  key: "other",
  title: "Other posts",
  marathi: "इतर पदे",
  designations: [],
  match: [],
};

/** Every canonical designation, in hierarchy order, for the staff form. */
export const DESIGNATION_OPTIONS = STAFF_TIERS.flatMap((tier) => tier.designations);

/** Place a designation in its tier. The longest matching fragment wins. */
export function tierForDesignation(designation: string): StaffTier {
  const value = designation.trim().toLowerCase();
  let best: StaffTier | null = null;
  let bestLength = 0;

  for (const tier of STAFF_TIERS) {
    for (const fragment of tier.match) {
      if (value.includes(fragment) && fragment.length > bestLength) {
        best = tier;
        bestLength = fragment.length;
      }
    }
  }

  return best ?? OTHER_TIER;
}

export function tierOrder(tier: StaffTier): number {
  const index = STAFF_TIERS.findIndex((candidate) => candidate.key === tier.key);
  return index === -1 ? STAFF_TIERS.length : index;
}

/** Group people by designation tier, senior-most tier first, codes in order within a tier. */
export function groupStaffByDesignation<T extends { designation: string; employeeCode: string }>(
  people: T[],
): { tier: StaffTier; members: T[] }[] {
  const buckets = new Map<string, { tier: StaffTier; members: T[] }>();

  for (const person of people) {
    const tier = tierForDesignation(person.designation);
    const bucket = buckets.get(tier.key) ?? { tier, members: [] };
    bucket.members.push(person);
    buckets.set(tier.key, bucket);
  }

  return [...buckets.values()]
    .sort((a, b) => tierOrder(a.tier) - tierOrder(b.tier))
    .map((bucket) => ({
      ...bucket,
      members: bucket.members.sort((a, b) => a.employeeCode.localeCompare(b.employeeCode)),
    }));
}
