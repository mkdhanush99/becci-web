import { dobProblem } from "./dob";
// Registration form definition — single source of truth for the wizard UI, server validation,
// admin display and document requirements. Follows the client's Master Build Prompt §5–§10.

export type V = Record<string, unknown>;
export type FieldType =
  | "text" | "email" | "tel" | "date" | "number" | "textarea" | "select" | "radio" | "cards" | "multi"
  | "age" | "addrState" | "district" | "pincode" | "communityState" | "community" | "file"
  | "verifyUdyam" | "verifyGst" | "verifyCin" | "repeater" | "info";

export type Field = {
  name: string; label: string; type: FieldType;
  required?: boolean; options?: string[]; help?: string; placeholder?: string;
  showIf?: (v: V, all: V) => boolean; // v = current scope (business item or root), all = root
  fields?: Field[]; addLabel?: string; // repeater
  optionLabels?: Record<string, string>; // display text for stored option values
  docKind?: string; // file
  half?: boolean;
};
export type Step = {
  key: string; title: string; intro: string; phase: 1 | 2;
  scope?: "business"; // fields live in all.businesses[i]
  showIf?: (all: V) => boolean;
  fields: Field[];
};

const yes = (k: string) => (v: V) => v[k] === "Yes";
const is = (k: string, ...vals: string[]) => (v: V) => vals.includes(String(v[k] ?? ""));
const has = (k: string, val: string) => (v: V) => Array.isArray(v[k]) && (v[k] as string[]).includes(val);

export const MEMBER_TYPES = [
  { key: "INDIVIDUAL", title: "Individual", desc: "Students, homemakers, salaried and self-employed persons, entrepreneurs and others." },
  { key: "BUSINESS", title: "Business / Company", desc: "Proprietorships, partnerships, LLPs, companies, societies and institutions — registered by an authorised representative." },
];

/** Gender options (single source of truth for registration and the full application). */
export const GENDERS = ["Male", "Female", "Others"];
// The 21 specified disabilities in the Rights of Persons with Disabilities Act, 2016 (Schedule).
export const DISABILITY_TYPES = ["Blindness", "Low vision", "Leprosy cured persons", "Hearing impairment (deaf and hard of hearing)", "Locomotor disability",
  "Dwarfism", "Intellectual disability", "Mental illness", "Autism spectrum disorder", "Cerebral palsy", "Muscular dystrophy",
  "Chronic neurological conditions", "Specific learning disabilities", "Multiple sclerosis", "Speech and language disability", "Thalassemia",
  "Haemophilia", "Sickle cell disease", "Multiple disabilities including deaf-blindness", "Acid attack victims", "Parkinson's disease"];
export const DISABILITY_CERT_STATUS = ["UDID card or disability certificate issued", "Applied, waiting for certificate", "Not applied yet"];
export const PROFESSIONS = ["Student", "Homemaker", "Self-employed", "Salaried", "Business Owner / Entrepreneur", "Other / Not Currently Employed"];
const YES_NO = ["Yes", "No"];

export const INDIAN_STATES = ["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"];

// ponytail: districts only for launch states; others type freely. Mandal/Taluk is free text until a reliable master is loaded.
export const DISTRICTS: Record<string, string[]> = {
  Telangana: ["Adilabad", "Bhadradri Kothagudem", "Hanumakonda", "Hyderabad", "Jagtial", "Jangaon", "Jayashankar Bhupalpally", "Jogulamba Gadwal", "Kamareddy", "Karimnagar", "Khammam", "Kumuram Bheem Asifabad", "Mahabubabad", "Mahabubnagar", "Mancherial", "Medak", "Medchal–Malkajgiri", "Mulugu", "Nagarkurnool", "Nalgonda", "Narayanpet", "Nirmal", "Nizamabad", "Peddapalli", "Rajanna Sircilla", "Rangareddy", "Sangareddy", "Siddipet", "Suryapet", "Vikarabad", "Wanaparthy", "Warangal", "Yadadri Bhuvanagiri"],
  "Andhra Pradesh": ["Alluri Sitharama Raju", "Anakapalli", "Anantapur", "Annamayya", "Bapatla", "Chittoor", "Dr. B.R. Ambedkar Konaseema", "East Godavari", "Eluru", "Guntur", "Kakinada", "Krishna", "Kurnool", "Nandyal", "NTR", "Palnadu", "Parvathipuram Manyam", "Prakasam", "Sri Potti Sriramulu Nellore", "Sri Sathya Sai", "Srikakulam", "Tirupati", "Visakhapatnam", "Vizianagaram", "West Godavari", "YSR Kadapa"],
};

export const TURNOVER = ["Below ₹10 Lakh", "₹10–20 Lakh", "₹20–40 Lakh", "₹40 Lakh–₹1 Crore", "₹1–5 Crore", "₹5–10 Crore", "₹10–50 Crore", "Above ₹50 Crore"];
export const CONSTITUTIONS = ["Sole Proprietorship", "Partnership Firm", "Limited Liability Partnership", "One Person Company", "Private Limited Company", "Public Limited Company", "Producer Company", "Cooperative Society", "Self Help Group", "Society / Trust", "Other"];
const COMPANY = ["One Person Company", "Private Limited Company", "Public Limited Company", "Producer Company"];

export const ageOf = (dob: unknown) => {
  const d = new Date(String(dob || ""));
  if (isNaN(d.getTime())) return null;
  const n = new Date();
  return n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
};
export const isBizType = (all: V) => ["BUSINESS", "INSTITUTION"].includes(String(all.memberType));
export const isBusinessFlow = (all: V) => all.profession === "Business Owner / Entrepreneur" || isBizType(all);

// ---------------- PHASE 1 ----------------
const PHASE1: Step[] = [
  { key: "category", phase: 1, title: "How would you like to register with BECCI?", intro: "Business / Company registrations are made by the owner or an authorised representative — we take your personal details first, then the business.", fields: [
    { name: "memberType", label: "Register as", type: "cards", options: ["INDIVIDUAL", "BUSINESS"], optionLabels: { INDIVIDUAL: "Individual", BUSINESS: "Business / Company" }, required: true },
  ] },
  { key: "personal", phase: 1, title: "Personal details", intro: "Tell us about yourself. For business and institutional membership, enter the authorised representative's details.", fields: [
    { name: "firstName", label: "First name", type: "text", required: true, half: true, help: "If you use a single name, enter it here." },
    { name: "middleName", label: "Middle name", type: "text", half: true },
    { name: "lastName", label: "Last name / Surname", type: "text", required: true, half: true, help: "Single-name applicants may repeat their name or enter initials." },
    { name: "relationName", label: "Father's / Spouse's name", type: "text", required: true, half: true },
    { name: "dob", label: "Date of birth", type: "date", required: true, half: true },
    { name: "age", label: "Age", type: "age", half: true },
    { name: "gender", label: "Gender", type: "select", options: GENDERS, required: true, half: true },
    { name: "mobile", label: "Mobile number", type: "tel", required: true, half: true, help: "OTP will be sent to this number." },
    { name: "altMobile", label: "Alternate mobile number", type: "tel", half: true },
    { name: "email", label: "Email ID", type: "email", required: true, half: true },
    { name: "photo", label: "Profile photograph (optional)", type: "file", docKind: "photo" },
    { name: "guardianName", label: "Parent / guardian name", type: "text", required: true, half: true, showIf: (v) => (ageOf(v.dob) ?? 99) < 18 },
    { name: "guardianMobile", label: "Parent / guardian mobile", type: "tel", required: true, half: true, showIf: (v) => (ageOf(v.dob) ?? 99) < 18 },
    { name: "guardianConsent", label: "My parent / guardian consents to this registration", type: "radio", options: ["Yes"], required: true, showIf: (v) => (ageOf(v.dob) ?? 99) < 18 },
  ] },
  { key: "address", phase: 1, title: "Residential address", intro: "Enter your PIN code first to fill district and state automatically. You can edit everything.", fields: [
    { name: "pincode", label: "PIN code", type: "pincode", required: true, half: true },
    { name: "postOffice", label: "Post office", type: "text", half: true },
    { name: "house", label: "House / Flat number", type: "text", required: true, half: true },
    { name: "building", label: "Building / Apartment name", type: "text", half: true },
    { name: "street", label: "Street / Road name", type: "text", half: true },
    { name: "landmark", label: "Landmark", type: "text", half: true },
    { name: "city", label: "Village / Town / City", type: "text", required: true, half: true },
    { name: "mandal", label: "Mandal / Taluk / Tehsil", type: "text", half: true },
    { name: "addrState", label: "State", type: "addrState", required: true, half: true },
    { name: "district", label: "District", type: "district", required: true, half: true },
    { name: "country", label: "Country", type: "text", required: true, half: true },
  ] },
  { key: "community", phase: 1, title: "Caste / community details", intro: "BECCI is for OBC/BC communities. Select your state to see its community list. A certificate is not required now — we will ask if needed.", fields: [
    { name: "commState", label: "State (community list)", type: "communityState", required: true, half: true },
    { name: "communityId", label: "Caste / community", type: "community", required: true, half: true },
    { name: "otherCommunity", label: "Please enter your caste/community name", type: "text", required: true, showIf: (v) => v.communityId === "other" },
    { name: "certAvailable", label: "Do you have a caste certificate?", type: "radio", options: ["Yes", "No", "Applied for"], required: true },
    { name: "certNo", label: "Certificate number", type: "text", half: true, showIf: yes("certAvailable") },
    { name: "certAuthority", label: "Issuing authority", type: "text", half: true, showIf: yes("certAvailable") },
    { name: "certFile", label: "Upload certificate (optional now)", type: "file", docKind: "caste_certificate", showIf: yes("certAvailable") },
  ] },
  { key: "profession", phase: 1, title: "Profession", intro: "Which category best describes your current profession? We'll show only the questions that apply to you.", fields: [
    { name: "profession", label: "Primary profession", type: "cards", options: PROFESSIONS, required: true },
    { name: "secondary", label: "Secondary occupations (optional)", type: "multi", options: PROFESSIONS },
  ] },
];

// ---------------- PHASE 2 ----------------
const STUDENT_HELP = ["Scholarship Information", "Education Loan Guidance", "Skill Development", "Internship Opportunities", "Employment Assistance", "Entrepreneurship Awareness", "Business Exposure", "Industry Visits", "Startup Mentoring", "Startup Incubation", "Startup Funding Guidance", "Government Education Schemes", "Competitive Examination Guidance", "Career Counselling", "Entrepreneur Networking", "Other"];
const HOME_HELP = ["Women Entrepreneurship Schemes", "PM Mudra Yojana Guidance", "PMEGP Guidance", "Applicable State Government Schemes", "SHG Formation and Support", "Home-based Business Opportunities", "Franchise Opportunities", "Product Marketing", "Branding", "Online Selling", "E-commerce", "Packaging and Labelling", "Skill Development", "Business Training", "Working Capital Assistance", "Business Loans", "Market Linkages", "Exhibitions", "Mentorship", "Other"];
const SELF_PROFS = ["Weaver / Textile Worker", "Tailor / Fashion Designer", "Carpenter", "Mason / Construction Worker", "Goldsmith / Jewellery Artisan", "Potter / Ceramic Artisan", "Fisheries", "Dairy / Livestock / Poultry", "Agriculture-related Occupation", "Electrician", "Plumber", "Mechanic", "Technician", "Consultant", "Professional Services", "IT / Digital Services", "Transport Services", "Beauty / Wellness Services", "Other"];
const SELF_HELP = ["Small Business Loans", "Working Capital", "Government Subsidies", "Equipment Finance", "Machinery Finance", "Udyam Registration", "GST Registration", "Business Formalisation", "Franchise Opportunities", "Business Expansion", "Marketing", "Digital Marketing", "E-commerce", "Market Linkages", "Technology Upgradation", "Training", "Mentoring", "Other"];
const SAL_HELP = ["Employment Opportunities", "Better Career Opportunities", "Skill Development", "Leadership Training", "Management Training", "Professional Networking", "Government Employment Information", "Entrepreneurship Guidance", "Starting a Side Business", "Starting a Full-time Business", "Business Loans", "Franchise Opportunities", "Startup Mentoring", "Financial Planning", "Other"];
const BIZ_HELP = ["Business Loans", "Working Capital", "Term Loans", "Machinery Finance", "Government Subsidies", "Central Government Schemes", "State Government Schemes", "Credit Guarantee Assistance", "Business Expansion", "New Branch Expansion", "Franchise Opportunities", "Franchise Acquisition", "Joint Ventures", "Business Partnerships", "Investor Connections", "Startup Funding", "Technology Upgradation", "Digital Transformation", "Branding and Marketing", "E-commerce", "Domestic Market Linkages", "Export Opportunities", "Vendor Registration", "Government Procurement", "GeM Registration", "Tender Assistance", "Raw Material Procurement", "Bulk Purchasing", "Infrastructure", "Industrial Land", "Industrial Shed", "Skilled Manpower", "Business Mentoring", "Legal Assistance", "Taxation Assistance", "Accounting Assistance", "Trademark and Patent Assistance", "Other"];
const REGS = ["PAN", "TAN", "CIN", "LLPIN", "FSSAI", "Import Export Code", "EPFO", "ESIC", "Factory Licence", "Professional Tax Registration", "Trademark Registration", "GeM Seller Registration", "Startup India / DPIIT Recognition", "Other Industry-specific Licence"];
const prof = (p: string) => (all: V) => all.profession === p && !isBusinessFlow({ ...all, profession: "" });

const homeBiz = (v: V) => ["Home-based Business", "Self-employment", "Handicrafts / Traditional Occupation", "Online Selling", "Other Income-generating Activity"].includes(String(v.homeActivity ?? ""));

const PERSON: Field[] = [
  { name: "name", label: "Name", type: "text", required: true, half: true },
  { name: "designation", label: "Designation", type: "text", half: true },
  { name: "phone", label: "Contact number", type: "tel", half: true },
  { name: "email", label: "Email", type: "email", half: true },
  { name: "share", label: "Ownership / shareholding %", type: "number", half: true },
  { name: "din", label: "DIN (directors)", type: "text", half: true },
];

const PHASE2: Step[] = [
  // A. Student
  { key: "student_edu", phase: 2, title: "Educational details", intro: "Your current or most recent education.", showIf: prof("Student"), fields: [
    { name: "qualification", label: "Highest educational qualification", type: "select", options: ["Below 10th", "10th", "Intermediate / 12th", "Diploma / ITI", "Graduate", "Post Graduate", "Doctorate"], required: true, half: true },
    { name: "studying", label: "Currently studying?", type: "radio", options: YES_NO, required: true, half: true },
    { name: "course", label: "Course / Degree", type: "text", half: true, showIf: yes("studying") },
    { name: "stream", label: "Stream / Specialisation", type: "text", half: true, showIf: yes("studying") },
    { name: "college", label: "College / Institution", type: "text", half: true, showIf: yes("studying") },
    { name: "university", label: "University", type: "text", half: true, showIf: yes("studying") },
    { name: "yearOfStudy", label: "Current year of study", type: "select", options: ["1st", "2nd", "3rd", "4th", "5th"], half: true, showIf: yes("studying") },
    { name: "gradYear", label: "Expected graduation year", type: "number", half: true, showIf: yes("studying") },
    { name: "collegeState", label: "College state", type: "addrState", half: true, showIf: yes("studying") },
    { name: "collegeDistrict", label: "College district", type: "district", half: true, showIf: yes("studying") },
    { name: "academic", label: "Academic performance (optional)", type: "text", half: true },
  ] },
  { key: "student_help", phase: 2, title: "Assistance you need", intro: "Select everything BECCI can help you with.", showIf: prof("Student"), fields: [
    { name: "studentHelp", label: "Assistance required", type: "multi", options: STUDENT_HELP, required: true },
  ] },
  { key: "student_ent", phase: 2, title: "Entrepreneurship interest", intro: "Tell us about your business ambitions.", showIf: prof("Student"), fields: [
    { name: "wantsBusiness", label: "Are you interested in starting a business?", type: "radio", options: YES_NO, required: true, half: true },
    { name: "hasIdea", label: "Do you have a business idea?", type: "radio", options: YES_NO, half: true },
    { name: "idea", label: "Describe your business idea", type: "textarea", showIf: yes("hasIdea") },
    { name: "industry", label: "Which industry interests you?", type: "text", half: true },
    { name: "wantsMentor", label: "Would you like a business mentor?", type: "radio", options: YES_NO, half: true },
    { name: "programmes", label: "Participate in entrepreneurship programmes?", type: "radio", options: YES_NO, half: true },
  ] },
  // B. Homemaker
  { key: "home_activity", phase: 2, title: "Current activity", intro: "Are you currently engaged in any income-generating activity?", showIf: prof("Homemaker"), fields: [
    { name: "homeActivity", label: "Current activity", type: "radio", options: ["Home-based Business", "Self-employment", "Handicrafts / Traditional Occupation", "Online Selling", "Other Income-generating Activity", "Not Currently Engaged", "Interested in Starting a Business"], required: true },
    { name: "hbName", label: "Business name", type: "text", half: true, showIf: homeBiz },
    { name: "hbNature", label: "Nature of business", type: "text", half: true, showIf: homeBiz },
    { name: "hbProducts", label: "Products / services", type: "text", half: true, showIf: homeBiz },
    { name: "hbYears", label: "Years of operation", type: "number", half: true, showIf: homeBiz },
    { name: "hbIncome", label: "Approximate monthly income (optional)", type: "text", half: true, showIf: homeBiz },
    { name: "hbPeople", label: "Number of people involved", type: "number", half: true, showIf: homeBiz },
    { name: "hbRegistered", label: "Business registration status", type: "select", options: ["Registered", "Not registered", "Applied"], half: true, showIf: homeBiz },
    { name: "hbUdyam", label: "Udyam registration status", type: "select", options: ["Yes", "No", "Applied"], half: true, showIf: homeBiz },
    { name: "hbLocation", label: "Business location", type: "text", half: true, showIf: homeBiz },
    { name: "hbBank", label: "Bank account available for business?", type: "radio", options: YES_NO, half: true, showIf: homeBiz },
  ] },
  { key: "home_help", phase: 2, title: "Assistance required", intro: "Select everything BECCI can help you with.", showIf: prof("Homemaker"), fields: [
    { name: "homeHelp", label: "Assistance required", type: "multi", options: HOME_HELP, required: true },
    { name: "homeIntent", label: "Would you like to start a business if guidance and suitable opportunities are provided?", type: "radio", options: ["Immediately", "Within Six Months", "Within One Year", "Exploring Options", "Not Interested Currently"], required: true },
  ] },
  // C. Self-employed
  { key: "self_prof", phase: 2, title: "Professional information", intro: "About your work.", showIf: prof("Self-employed"), fields: [
    { name: "selfProfession", label: "Nature of profession", type: "select", options: SELF_PROFS, required: true, half: true },
    { name: "selfOther", label: "Other profession", type: "text", half: true, showIf: is("selfProfession", "Other") },
    { name: "selfYears", label: "Years of experience", type: "number", half: true },
    { name: "selfIndependent", label: "Working independently?", type: "radio", options: YES_NO, half: true },
    { name: "selfTradeName", label: "Business / trade name", type: "text", half: true },
    { name: "selfRegistration", label: "Registration status", type: "select", options: ["Registered", "Not registered", "Applied"], half: true },
    { name: "selfWorkers", label: "Number of assistants / workers", type: "number", half: true },
    { name: "selfIncome", label: "Approximate annual income (optional)", type: "text", half: true },
    { name: "selfLocation", label: "Work location", type: "text", half: true },
    { name: "selfUdyam", label: "Udyam registration status", type: "select", options: ["Yes", "No", "Applied"], half: true },
    { name: "selfGst", label: "GST registration status", type: "select", options: ["Yes", "No", "Not applicable"], half: true },
  ] },
  { key: "self_help", phase: 2, title: "Assistance required", intro: "Select everything BECCI can help you with.", showIf: prof("Self-employed"), fields: [
    { name: "selfHelp", label: "Assistance required", type: "multi", options: SELF_HELP, required: true },
    { name: "selfFormalise", label: "Do you wish to convert your current profession into a formal enterprise?", type: "radio", options: ["Yes", "No", "Need guidance"], required: true },
  ] },
  // D. Salaried
  { key: "sal_emp", phase: 2, title: "Employment details", intro: "About your current job.", showIf: prof("Salaried"), fields: [
    { name: "employer", label: "Employer / organisation name", type: "text", required: true, half: true },
    { name: "salIndustry", label: "Industry", type: "text", half: true },
    { name: "designation", label: "Designation", type: "text", half: true },
    { name: "empType", label: "Employment type", type: "select", options: ["Government", "Private", "PSU", "Other"], required: true, half: true },
    { name: "salYears", label: "Years of experience", type: "number", half: true },
    { name: "salLocation", label: "Work location", type: "text", half: true },
    { name: "salaryRange", label: "Salary range (optional)", type: "select", options: ["Below ₹3 Lakh", "₹3–6 Lakh", "₹6–12 Lakh", "₹12–25 Lakh", "Above ₹25 Lakh"], half: true },
    { name: "salQualification", label: "Highest qualification", type: "text", half: true },
    { name: "salSkills", label: "Professional skills", type: "textarea" },
  ] },
  { key: "sal_help", phase: 2, title: "Assistance & entrepreneurship interest", intro: "How can BECCI help you?", showIf: prof("Salaried"), fields: [
    { name: "salHelp", label: "Assistance required", type: "multi", options: SAL_HELP, required: true },
    { name: "salInterest", label: "Entrepreneurship interest", type: "radio", options: ["Interested in Business Alongside Employment", "Interested in Starting a Business After Employment", "Interested but Need Guidance", "Not Currently Interested"], required: true },
  ] },
  // Other / not employed
  { key: "other_info", phase: 2, title: "About you", intro: "Tell us what you are looking for.", showIf: prof("Other / Not Currently Employed"), fields: [
    { name: "otherStatus", label: "Current status", type: "text", required: true },
    { name: "otherHelp", label: "Assistance required", type: "multi", options: ["Employment Opportunities", "Skill Development", "Entrepreneurship Guidance", "Government Schemes", "Business Loans", "Mentoring", "Other"], required: true },
  ] },

  // E. Business owner / enterprise (per business; all.businesses[i])
  { key: "biz_verify", phase: 2, scope: "business", title: "Business type & verification", intro: "Choose your business type. We'll verify it and fill in the official details automatically.", showIf: isBusinessFlow, fields: [
    { name: "constitution", label: "Business type (legal constitution)", type: "select", options: [...CONSTITUTIONS, "Unregistered business"], required: true },
    { name: "cin", label: "Company CIN", type: "verifyCin", required: true, showIf: is("constitution", ...COMPANY),
      help: "Company details and directors are fetched from the MCA register." },
    { name: "hasGst", label: "Is the business registered under GST?", type: "radio", options: ["Yes", "No"], required: true, showIf: (v) => !!v.constitution && !COMPANY.includes(String(v.constitution)) && v.constitution !== "Unregistered business" },
    { name: "gstin", label: "GSTIN", type: "verifyGst", required: true, showIf: (v) => v.hasGst === "Yes" && !COMPANY.includes(String(v.constitution)) },
    { name: "hasUdyam", label: "Do you have an Udyam Registration?", type: "radio", options: ["Yes", "No", "Applied For"], required: true, showIf: (v) => v.constitution === "Unregistered business" || v.hasGst === "No" },
    { name: "udyam", label: "Udyam registration number", type: "verifyUdyam", required: true, showIf: (v) => v.hasUdyam === "Yes" && (v.constitution === "Unregistered business" || v.hasGst === "No") },
  ] },
  { key: "biz_basic", phase: 2, scope: "business", title: "E1 · Basic business information", intro: "Details of the enterprise.", showIf: isBusinessFlow, fields: [
    { name: "name", label: "Enterprise / business name", type: "text", required: true, half: true },
    { name: "brand", label: "Brand / trade name", type: "text", half: true },
    { name: "yearEst", label: "Year of establishment", type: "number", half: true },
    { name: "incDate", label: "Date of incorporation", type: "date", half: true },
    { name: "nature", label: "Nature of business", type: "select", options: ["Manufacturing", "Services", "Trading", "Manufacturing and Trading", "Other"], required: true, half: true },
    { name: "industry", label: "Industry", type: "text", required: true, half: true },
    { name: "activity", label: "Business activity", type: "text", half: true },
    { name: "products", label: "Products manufactured", type: "text", half: true, showIf: is("nature", "Manufacturing", "Manufacturing and Trading") },
    { name: "services", label: "Services offered", type: "text", half: true, showIf: is("nature", "Services", "Other") },
    { name: "employees", label: "Number of employees", type: "number", half: true },
    { name: "branches", label: "Number of branches", type: "number", half: true },
    { name: "website", label: "Website", type: "text", half: true },
    { name: "bizEmail", label: "Business email", type: "email", half: true },
    { name: "bizPhone", label: "Business contact number", type: "tel", half: true },
  ] },
  { key: "biz_legal", phase: 2, scope: "business", title: "E2 · Legal details", intro: "Only the details that apply to your business type.", showIf: isBusinessFlow, fields: [
    { name: "proprietor", label: "Proprietor name", type: "text", half: true, showIf: is("constitution", "Sole Proprietorship") },
    { name: "pan", label: "PAN", type: "text", half: true, showIf: is("constitution", "Sole Proprietorship", "Partnership Firm", "Limited Liability Partnership", ...COMPANY) },
    { name: "regInfo", label: "Registration information", type: "text", showIf: is("constitution", "Sole Proprietorship", "Other") },
    { name: "llpin", label: "LLPIN", type: "text", half: true, showIf: is("constitution", "Limited Liability Partnership") },
    { name: "regOffice", label: "Registered office", type: "text", showIf: is("constitution", "Private Limited Company", "Public Limited Company") },
    { name: "coopRegNo", label: "Registration number", type: "text", half: true, showIf: is("constitution", "Cooperative Society", "Self Help Group", "Society / Trust") },
    { name: "coopAuthority", label: "Registration authority", type: "text", half: true, showIf: is("constitution", "Cooperative Society", "Society / Trust") },
    { name: "groupMembers", label: "Number of members", type: "number", half: true, showIf: is("constitution", "Self Help Group", "Producer Company", "Cooperative Society") },
    { name: "partners", label: "Partners / directors / office bearers", type: "repeater", addLabel: "Add person", fields: PERSON,
      showIf: is("constitution", "Partnership Firm", "Limited Liability Partnership", ...COMPANY, "Cooperative Society", "Self Help Group", "Society / Trust"),
      help: "Partners (with profit share), designated partners, directors / shareholders, or office bearers." },
  ] },
  { key: "biz_turnover", phase: 2, scope: "business", title: "E5 · Turnover", intro: "Approximate annual turnover by financial year.", showIf: isBusinessFlow, fields: [
    { name: "turnoverFy", label: "Financial year", type: "select", options: ["2026-27", "2025-26", "2024-25", "2023-24"], required: true, half: true },
    { name: "turnoverRange", label: "Annual turnover", type: "select", options: TURNOVER, required: true, half: true },
    { name: "turnoverExact", label: "Exact amount (₹, optional)", type: "number", half: true },
    { name: "turnoverPrev1", label: "Previous year turnover (optional)", type: "select", options: TURNOVER, half: true },
    { name: "turnoverPrev2", label: "Two years ago (optional)", type: "select", options: TURNOVER, half: true },
  ] },
  { key: "biz_regs", phase: 2, scope: "business", title: "E6 · Other registrations", intro: "Tick only the registrations your enterprise has.", showIf: isBusinessFlow, fields: [
    { name: "regs", label: "Registrations held", type: "multi", options: REGS },
    ...REGS.filter((r) => !["PAN", "CIN", "LLPIN"].includes(r)).map((r): Field => ({ name: `reg_${r.replace(/\W+/g, "_")}`, label: `${r} number`, type: "text", half: true, showIf: has("regs", r) })),
  ] },
  { key: "biz_address", phase: 2, scope: "business", title: "E7 · Business addresses", intro: "Registered office and other places of business.", showIf: isBusinessFlow, fields: [
    { name: "roAddress", label: "Registered office address", type: "textarea", required: true },
    { name: "roDistrict", label: "District", type: "text", half: true },
    { name: "roState", label: "State", type: "addrState", half: true },
    { name: "ppobSame", label: "Principal place of business same as registered office?", type: "radio", options: YES_NO, required: true },
    { name: "ppobAddress", label: "Principal place of business", type: "textarea", showIf: is("ppobSame", "No") },
    { name: "factoryAddress", label: "Factory / manufacturing unit (if any)", type: "textarea", showIf: (v) => String(v.nature ?? "").includes("Manufacturing") },
    { name: "locations", label: "Other branches / locations", type: "repeater", addLabel: "Add location", fields: [
      { name: "type", label: "Type", type: "select", options: ["Branch", "Operational office", "Warehouse", "Correspondence", "Factory"], half: true },
      { name: "address", label: "Address", type: "text", required: true, half: true },
    ] },
  ] },
  { key: "biz_promoters", phase: 2, scope: "business", title: "E8 · Promoters / owners", intro: "Owners, promoters and sister concerns. Women ownership and community details are voluntary.", showIf: isBusinessFlow, fields: [
    { name: "promoters", label: "Promoters / owners", type: "repeater", addLabel: "Add promoter", fields: PERSON },
    { name: "womenOwned", label: "Women-owned / women-led (voluntary)", type: "select", options: ["Yes", "No", "Prefer not to say"], half: true },
    { name: "sisterConcerns", label: "Other businesses / sister concerns / group companies", type: "textarea" },
  ] },
  { key: "biz_fin", phase: 2, scope: "business", title: "E9 · Financial & operational information", intro: "Approximate figures are fine.", showIf: isBusinessFlow, fields: [
    { name: "plantInvestment", label: "Investment in plant & machinery (₹)", type: "number", half: true },
    { name: "equipmentInvestment", label: "Investment in equipment (₹)", type: "number", half: true },
    { name: "permanentEmp", label: "Permanent employees", type: "number", half: true },
    { name: "contractEmp", label: "Contractual employees", type: "number", half: true },
    { name: "womenEmp", label: "Women employees", type: "number", half: true },
    { name: "exports", label: "Export activity?", type: "radio", options: YES_NO, half: true },
    { name: "exportTurnover", label: "Export turnover (₹)", type: "number", half: true, showIf: yes("exports") },
    { name: "imports", label: "Import activity?", type: "radio", options: YES_NO, half: true },
    { name: "majorProducts", label: "Major products", type: "text", half: true },
    { name: "rawMaterials", label: "Raw materials", type: "text", half: true },
    { name: "customers", label: "Major customers (optional)", type: "text", half: true },
    { name: "suppliers", label: "Major suppliers (optional)", type: "text", half: true },
    { name: "capacity", label: "Production capacity", type: "text", half: true, showIf: (v) => String(v.nature ?? "").includes("Manufacturing") },
  ] },
  { key: "biz_needs", phase: 2, scope: "business", title: "E10–E11 · Requirements & funding", intro: "What assistance or opportunities are you looking for?", showIf: isBusinessFlow, fields: [
    { name: "needs", label: "Assistance / opportunities", type: "multi", options: BIZ_HELP, required: true },
    { name: "funding", label: "Approximate funding requirement", type: "select", options: ["Below ₹5 Lakh", "₹5–10 Lakh", "₹10–25 Lakh", "₹25–50 Lakh", "₹50 Lakh–₹1 Crore", "₹1–5 Crore", "₹5–10 Crore", "Above ₹10 Crore", "Not Currently Seeking Funding"], required: true, half: true },
    { name: "fundingPurpose", label: "Purpose", type: "multi", options: ["Working Capital", "Machinery", "Expansion", "New Business", "Technology", "Infrastructure", "Other"], showIf: (v) => !!v.funding && v.funding !== "Not Currently Seeking Funding" },
    { name: "fundingWhen", label: "Timeframe", type: "select", options: ["Immediately", "Within Three Months", "Within Six Months", "Within One Year", "Exploring Options"], half: true, showIf: (v) => !!v.funding && v.funding !== "Not Currently Seeking Funding" },
  ] },

  // Common (§8)
  { key: "common", phase: 2, title: "Skills, interests & contribution", intro: "Common to all members.", fields: [
    { name: "skills", label: "Skills and interests", type: "multi", options: ["Entrepreneurship", "Business Management", "Finance and Accounting", "Marketing and Sales", "Technology and Innovation", "Agriculture", "Manufacturing", "Exports and International Trade", "Government Schemes", "Skill Development", "Traditional Occupations", "Leadership", "Networking", "Community Development"] },
    { name: "contribute", label: "Would you like to contribute to the organisation?", type: "multi", options: ["Mentor Other Members", "Conduct Training", "Share Business Knowledge", "Provide Internships", "Provide Employment Opportunities", "Become District-level Volunteer", "Become State-level Volunteer", "Participate in Exhibitions", "Support New Entrepreneurs", "Not Currently Interested"] },
    { name: "disability", label: "Disability status (optional)", type: "select", options: ["No", "Yes", "Prefer not to say"], half: true },
    { name: "veteran", label: "Veteran / ex-serviceman (optional)", type: "select", options: ["No", "Yes"], half: true },
    { name: "language", label: "Preferred communication language", type: "select", options: ["English", "Telugu", "Hindi", "Other"], required: true, half: true },
    { name: "channels", label: "Preferred communication channels", type: "multi", options: ["SMS", "Email", "WhatsApp", "Phone call"], required: true },
    { name: "linkedin", label: "LinkedIn profile", type: "text", half: true },
    { name: "referral", label: "How did you hear about BECCI?", type: "select", options: ["Member referral", "Social media", "Event", "News", "Friend / family", "Other"], half: true },
    { name: "referrerId", label: "Referring member ID", type: "text", half: true, showIf: is("referral", "Member referral") },
  ] },
  // Documents (§9) — list computed by docsFor()
  { key: "documents", phase: 2, title: "Documents", intro: "Upload only what applies to you. Files are private: PDF, JPG or PNG, up to 5 MB each.", fields: [] },
  // Declaration (§10)
  { key: "declaration", phase: 2, title: "Declaration & consent", intro: "Please read carefully. Optional consents are separate and can be left unticked.", fields: [
    { name: "decl", label: "Declarations", type: "multi", required: true, options: [
      "I declare that the information provided is true and correct to the best of my knowledge.",
      "I authorise the organisation to verify the information and documents submitted, to the extent legally permitted.",
      "I understand that submission does not automatically guarantee membership approval.",
      "I agree to abide by the organisation's MOA, AOA, Bye-Laws and applicable rules.",
      "I understand that misleading information may result in rejection or cancellation, subject to applicable procedures.",
      "I understand that my personal and business information will be processed according to the Privacy Policy and applicable data protection laws.",
    ] },
    { name: "consentTerms", label: "I agree to the Terms and Conditions", type: "radio", options: ["Yes"], required: true },
    { name: "consentPrivacy", label: "I agree to the Privacy Policy", type: "radio", options: ["Yes"], required: true },
    { name: "consentComms", label: "I consent to membership-related communication", type: "radio", options: ["Yes"], required: true },
    { name: "optionalConsents", label: "Optional consents", type: "multi", options: ["Scheme and business opportunity communications", "Inclusion in the member directory", "Aadhaar-based verification, where applicable"] },
  ] },
];

export const STEPS: Step[] = [...PHASE1, ...PHASE2];
export const phase1Steps = () => PHASE1;
export const allSteps = (all: V) => [...PHASE1, ...phase2Steps(all)];
export const phase2Steps = (all: V) => PHASE2.filter((s) => !s.showIf || s.showIf(all));
export const CONSENT_VERSION = "2026-11-v1";

// ---------------- documents (§9, conditional) ----------------
export type DocReq = { kind: string; label: string; required: boolean };
export function docsFor(all: V): DocReq[] {
  const out: DocReq[] = [{ kind: "photo", label: "Photograph", required: false }];
  if (all.certAvailable === "Yes") out.push({ kind: "caste_certificate", label: "Caste certificate", required: false });
  if (all.profession === "Student") out.push({ kind: "education", label: "Educational certificate / student ID", required: false });
  if (all.profession === "Self-employed" || all.profession === "Salaried") out.push({ kind: "professional", label: "Professional certificate (if any)", required: false });
  const biz = (all.businesses as V[] | undefined) ?? [];
  biz.forEach((b, i) => {
    const n = biz.length > 1 ? ` — ${b.name || `Business ${i + 1}`}` : "";
    const c = String(b.constitution ?? "");
    if (b.udyam) out.push({ kind: `udyam_${i}`, label: `Udyam certificate${n}`, required: false });
    if (b.gstin) out.push({ kind: `gst_${i}`, label: `GST certificate${n}`, required: false });
    if (["Sole Proprietorship", "Partnership Firm", "Limited Liability Partnership", ...COMPANY].includes(c)) out.push({ kind: `pan_${i}`, label: `PAN card${n}`, required: false });
    if (c === "Partnership Firm") out.push({ kind: `deed_${i}`, label: `Partnership deed${n}`, required: true });
    if (c === "Limited Liability Partnership") out.push({ kind: `llp_${i}`, label: `LLP incorporation certificate${n}`, required: true });
    if (COMPANY.includes(c)) out.push({ kind: `inc_${i}`, label: `Certificate of incorporation${n}`, required: true }, { kind: `moa_${i}`, label: `MOA / AOA${n}`, required: false });
    const regs = (b.regs as string[] | undefined) ?? [];
    if (regs.includes("FSSAI")) out.push({ kind: `fssai_${i}`, label: `FSSAI licence${n}`, required: false });
    if (regs.includes("Import Export Code")) out.push({ kind: `iec_${i}`, label: `Import Export Code${n}`, required: false });
    if (regs.includes("Factory Licence")) out.push({ kind: `factory_${i}`, label: `Factory licence${n}`, required: false });
    if (regs.includes("Startup India / DPIIT Recognition")) out.push({ kind: `dpiit_${i}`, label: `Startup India recognition${n}`, required: false });
  });
  if (isBizType(all)) out.push({ kind: "authorisation", label: "Board resolution / authorisation letter for the representative", required: true });
  out.push({ kind: "other", label: "Other supporting document", required: false });
  return out;
}

// ---------------- validation ----------------
const empty = (x: unknown) => x === undefined || x === null || (typeof x === "string" && !x.trim()) || (Array.isArray(x) && !x.length);

export function validateFields(fields: Field[], v: V, all: V): string[] {
  const miss: string[] = [];
  for (const f of fields) {
    if (f.showIf && !f.showIf(v, all)) continue;
    const val = v[f.name];
    if (f.type === "repeater") {
      ((val as V[]) ?? []).forEach((item, i) => validateFields(f.fields ?? [], item, all).forEach((m) => miss.push(`${f.label} #${i + 1}: ${m}`)));
      continue;
    }
    if (f.type === "verifyUdyam" || f.type === "verifyGst") { if (f.required && empty(val)) miss.push(f.label); continue; }
    if (f.required && empty(val)) { miss.push(f.label); continue; }
    if (empty(val)) continue;
    const s = String(val);
    if ((f.type === "tel") && !/^[6-9]\d{9}$/.test(s)) miss.push(`${f.label} (10-digit mobile)`);
    if (f.type === "email" && !/^\S+@\S+\.\S+$/.test(s)) miss.push(`${f.label} (valid email)`);
    if (f.type === "pincode" && !/^\d{6}$/.test(s)) miss.push(`${f.label} (6 digits)`);
    if (f.type === "date" && f.name === "dob" && dobProblem(s)) miss.push(`${f.label} (${dobProblem(s)})`);
    else if (f.type === "date" && (isNaN(new Date(s).getTime()) || new Date(s) > new Date())) miss.push(`${f.label} (valid date)`);
  }
  return miss;
}

export function validateStep(step: Step, all: V, bi = 0): string[] {
  if (step.key === "documents") {
    const docs = (all.docs as Record<string, string> | undefined) ?? {};
    return docsFor(all).filter((d) => d.required && !docs[d.kind]).map((d) => `${d.label} is required`);
  }
  if (step.scope === "business") {
    const b = ((all.businesses as V[] | undefined) ?? [])[bi] ?? {};
    return validateFields(step.fields, b, all);
  }
  return validateFields(step.fields, all, all);
}

export function validateAll(all: V, phase: 1 | 2 | "all"): string[] {
  const steps = phase === 1 ? PHASE1 : phase === 2 ? phase2Steps(all) : allSteps(all);
  const out: string[] = [];
  for (const s of steps) {
    if (s.scope === "business") {
      const biz = (all.businesses as V[] | undefined) ?? [];
      if (!biz.length) out.push(`${s.title}: add at least one business`);
      biz.forEach((_, i) => validateStep(s, all, i).forEach((m) => out.push(`${s.title}${biz.length > 1 ? ` (business ${i + 1})` : ""}: ${m}`)));
    } else validateStep(s, all).forEach((m) => out.push(`${s.title}: ${m}`));
  }
  return out;
}

// Legacy flat keys used by directory / scheme matching / admin, derived from the structured answers.
export function flatten(all: V): V {
  const b0 = ((all.businesses as V[] | undefined) ?? [])[0] ?? {};
  const name = [all.firstName, all.middleName, all.lastName].filter(Boolean).join(" ");
  return {
    name, city: all.city, district: all.district, state: all.commState, occupation: all.profession,
    inBusiness: isBusinessFlow(all) ? "yes" : "no",
    enterpriseName: b0.name || all.hbName || all.selfTradeName || "", sector: b0.industry || "",
    products: b0.products || b0.services || all.hbProducts || "",
    udyam: b0.udyam || "", gstin: b0.gstin || "", cin: b0.cin || "", constitution: b0.constitution || "",
    yearEst: b0.yearEst || "", employees: b0.employees || "",
  };
}

// Profile completion: share of visible steps saved at least once.
export function completion(all: V): number {
  const steps = [...PHASE1, ...phase2Steps(all)];
  const done = new Set((all._done as string[] | undefined) ?? []);
  return Math.round((steps.filter((s) => done.has(s.key)).length / steps.length) * 100);
}
