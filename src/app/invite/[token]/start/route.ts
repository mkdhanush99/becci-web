// Remembers which invitation brought the visitor (httpOnly cookie, 30 days), then opens registration.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { INVITE_COOKIE } from "@/lib/invitations";

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const res = NextResponse.redirect(new URL("/register/details", req.url));
  if (/^[A-Za-z0-9_-]{8,40}$/.test(token) && (await db.invitation.findUnique({ where: { token }, select: { id: true } })))
    res.cookies.set(INVITE_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 30 * 864e2, path: "/" });
  return res;
}
