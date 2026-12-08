// POST /api/verification/cin  { "cin": "U94110TS2026NPL222589" }
import { cinVerificationService } from "@/lib/verification-services/cinVerificationService";
import { handleCheck } from "../handler";

export const dynamic = "force-dynamic";
export const POST = (req: Request) => handleCheck(req, "cin", cinVerificationService.verify);
