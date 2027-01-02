import { renderCertificatePdf } from "../../src/lib/pdf/certificate-pdf";
import { writeFileSync } from "node:fs";
(async () => {
  const base = { certNo: "BECCI-CERT-2026-000001", verifyUrl: "https://member.becci.in/verify/certificate/SAMPLE-TOKEN-NOT-VALID-0000000000", name: "Sample Member (Test Data)",
    memberNo: "BECCI-TS-000000", category: "Associate Membership", term: "lifetime", designation: "Proprietor", businessName: "Sample Enterprises (Test Data)",
    issuedOn: new Date("2026-12-11T06:00:00Z"), validUntil: null,
    heading: "Certificate of Membership", declaration: "has been duly admitted as a member of",
    recognition: "in recognition of their membership in the organisation and participation in its business and professional community.",
    validityStatement: "Valid subject to the current membership status recorded in the official BECCI membership verification system.",
    signatoryName: "", signatoryTitle: "", mark: { word: "SPECIMEN" as const, note: "SPECIMEN — sample with test data, not a valid certificate" } };
  writeFileSync(process.argv[2], await renderCertificatePdf(base));
})();
