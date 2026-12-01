# IMPLEMENTATION_PLAN
Order follows the master prompt §15. Each line is one module: build → test → commit.

**Phase 1 — Member onboarding**
1. ✅ Design system import · ✅ Registration (A1–A2-R) · ✅ OTP/sign-in/recovery (A0, A3, A3-D, A5) · ✅ Roles + aspirations (B1, B2)
2. ✅ Profession onboarding C1–C3, D1–D3, E1–E3, F1–F2 (+ Retired, Other) → `/onboarding/[role]`, save-and-continue
3. Member shell (Shell/Sidebar 7:96, Mobile tab bar 7:345, top bar 7:346) + T1 dashboard (returning / new) + T2 completion, T3 notifications, T4 settings, R0 verification
4. Business builder G0–G6 → Catalogue H1–H4, I1, J1, K1/K2, L1–L2, M1
5. Digital presence N1, networking O1–O4

**Phase 2 — Admin (Figma U0–U7)**
6. U0 MFA sign-in · U1 dashboard (real metrics) · U2/U3 members (masked data, reveal with reason) · verification centre queues · U4 master data (versioned) · U5 moderation · U6 audit · U7 roles/permissions (backend RBAC) · recovery requests queue

**Phase 3 — Passport**
7. P1–P3 privacy (server-side field filtering) · Q1–Q3 enquiries · S0–S5 Passport hub, configure, public/member views, share, QR (revocable) · S6 server-side PDF

**Phase 4–6** Integration Centre and adapters → production integrations (separate session, credentials) → QA, permissions/security tests, deployment docs.
