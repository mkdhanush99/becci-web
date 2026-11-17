// Run: npm run seed
// Communities: if prisma/obc-list.csv exists (export of the client's OBC List.xlsx
// with columns CASTE_NAME,C OBC,T BC,AP BC — Y/blank), it is imported. Otherwise a
// tiny SAMPLE set loads so the form works. Sample flags are NOT verified.
import { PrismaClient } from "@prisma/client";
import { existsSync, readFileSync } from "node:fs";

const db = new PrismaClient();
const yes = (v = "") => /^(y|yes|1|true|✓)$/i.test(v.trim());

async function communities() {
  const rows: { name: string; c: boolean; t: boolean; ap: boolean; ref: string }[] = [];
  const csv = "prisma/obc-list.csv";
  if (existsSync(csv)) {
    const [head, ...lines] = readFileSync(csv, "utf8").trim().split(/\r?\n/);
    const h = head.split(",").map((s) => s.trim().toUpperCase());
    const ix = (k: string) => h.indexOf(k);
    for (const l of lines) {
      const f = l.split(",");
      rows.push({ name: f[ix("CASTE_NAME")].trim(), c: yes(f[ix("C OBC")]), t: yes(f[ix("T BC")]), ap: yes(f[ix("AP BC")]), ref: "Client OBC List.xlsx" });
    }
  } else {
    for (const name of ["Goud", "Mudiraj", "Padmasali", "Yadava", "Rajaka", "Nayee Brahmin", "Kummari", "Vishwabrahmin", "Munnuru Kapu", "Mera"])
      rows.push({ name, c: true, t: true, ap: true, ref: "SAMPLE — replace with official list" });
  }
  for (const r of rows) {
    for (const [state, stateBc] of [["TG", r.t], ["AP", r.ap]] as const) {
      // Central OBC list is state-specific; the client sheet has one C OBC column, applied to both states.
      if (!r.c && !stateBc) continue;
      await db.community.upsert({
        where: { name_state: { name: r.name, state } },
        update: { centralObc: r.c, stateBc },
        create: { name: r.name, state, centralObc: r.c, stateBc, reference: r.ref },
      });
    }
  }
  console.log(`communities: ${rows.length} names`);
}

async function main() {
  await communities();

  for (const c of [
    { name: "General Membership", fee: 0, features: "dashboard,directory,schemes,support,events,invite" },
    { name: "Networking Membership", fee: 0, features: "dashboard,directory,networking,marketplace,schemes,support,events,invite" },
  ]) await db.category.upsert({ where: { name: c.name }, update: {}, create: c });

  // Samples load published so the finder isn't empty; research team must verify each.
  if (!(await db.scheme.count())) await db.scheme.createMany({ data: [
    { name: "Prime Minister's Employment Generation Programme (PMEGP)", level: "Central", ministry: "Ministry of MSME", fundingType: "Subsidy", beneficiaries: "Individuals above 18, SHGs, societies, trusts — new units", benefit: "Margin-money subsidy on bank-financed new micro enterprises (higher rate for special categories including OBC)", description: "Credit-linked subsidy programme for setting up new micro enterprises in non-farm sectors.", stages: "Aspiring,New", newUnitOnly: true, link: "https://www.kviconline.gov.in/pmegpeportal/" },
    { name: "Pradhan Mantri MUDRA Yojana", level: "Central", ministry: "Department of Financial Services", fundingType: "Loan", beneficiaries: "Non-corporate, non-farm micro and small enterprises", benefit: "Collateral-free loans under Shishu, Kishore, Tarun and Tarun Plus", description: "Loans through banks, NBFCs and MFIs for income-generating micro enterprises.", stages: "Aspiring,New,Micro,Growing", link: "https://www.mudra.org.in/" },
    { name: "Credit Guarantee Scheme for Micro & Small Enterprises (CGTMSE)", level: "Central", ministry: "Ministry of MSME / SIDBI", fundingType: "Credit Guarantee", beneficiaries: "New and existing micro and small enterprises", benefit: "Guarantee cover on collateral-free credit from member lending institutions", description: "Makes collateral-free credit available to MSEs by guaranteeing lenders.", stages: "New,Micro,Growing", applicant: "business", link: "https://www.cgtmse.in/" },
    { name: "MSE Sustainable (ZED) Certification", level: "Central", ministry: "Ministry of MSME", fundingType: "Subsidy", beneficiaries: "Udyam-registered MSMEs", benefit: "Subsidy on certification cost for Bronze, Silver and Gold levels", description: "Zero Defect Zero Effect certification and handholding for MSMEs.", stages: "Micro,Growing,Established", requiresUdyam: true, applicant: "business", link: "https://zed.msme.gov.in/" },
    { name: "Startup India Seed Fund Scheme", level: "Central", ministry: "DPIIT", fundingType: "Grant", beneficiaries: "DPIIT-recognised startups, through selected incubators", benefit: "Seed support for proof of concept, prototype, trials and market entry", description: "Financial assistance to early-stage startups via eligible incubators.", stages: "New", applicant: "business", link: "https://seedfund.startupindia.gov.in/" },
  ].map((s) => ({ ...s, status: "published" })) });

  const admin = process.env.ADMIN_MOBILE;
  if (admin) await db.member.upsert({
    where: { mobile: admin },
    update: { role: "admin" },
    create: { mobile: admin, email: "", name: "BECCI Admin", dob: "", type: "INDIVIDUAL", status: "ACTIVE", role: "admin" },
  });
  console.log("seed done");
}
main().finally(() => db.$disconnect());
