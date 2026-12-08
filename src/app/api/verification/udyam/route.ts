// POST /api/verification/udyam  { "udyam": "UDYAM-TS-02-0012345" }
import { udyamVerificationService } from "@/lib/verification-services/udyamVerificationService";
import { handleCheck } from "../handler";

export const dynamic = "force-dynamic";
export const POST = (req: Request) => handleCheck(req, "udyam", udyamVerificationService.verify);
