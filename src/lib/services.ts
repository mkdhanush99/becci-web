// The member app's service directory: every member-facing service, grouped by what the member wants to do,
// each with a plain-language line. Used by Home (service grid), the Services directory and recently viewed.
// Every href is an existing route; nothing here adds product scope.
import type { IconName } from "@/design/icon-data";

export type Service = { key: string; label: string; href: string; icon: IconName; line: string; popular?: boolean };
export type ServiceCategory = { id: string; label: string; icon: IconName; line: string; services: Service[] };

const s = (key: string, label: string, href: string, icon: IconName, line: string, popular = false): Service => ({ key, label, href, icon, line, popular });

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  { id: "grow", label: "Find business", icon: "flag", line: "Leads, tenders, schemes and referrals", services: [
    s("opportunities", "Opportunities & schemes", "/discover", "flag", "Tenders, procurement and government schemes", true),
    s("biz-connect", "Biz Connect", "/biz-connect", "dashboard", "Your chapter's business network"),
    s("referrals", "Referrals", "/referrals", "share", "Give and track business referrals", true),
    s("requirements", "Requirements", "/requirements", "search", "Post what you need, answer what others need"),
    s("exchange", "Opportunity Exchange", "/exchange", "star", "Open opportunities shared by members"),
    s("consortiums", "Consortiums", "/consortiums", "users", "Join hands with members for bigger work"),
    s("partnerships", "Partnerships", "/partnerships", "briefcase", "Partnership offers between members"),
    s("becci-opportunities", "BECCI opportunities", "/opportunities", "flag", "Programmes run by BECCI"),
  ] },
  { id: "business", label: "Run my business", icon: "building", line: "Businesses, invoices, quotations and products", services: [
    s("businesses", "My businesses", "/businesses", "building", "Your business profiles and catalogue", true),
    s("invoices", "Invoices", "/invoices", "file-text", "Create, send and track invoices", true),
    s("quotes", "Quotations", "/quotes", "file-text", "Create and send quotations"),
    s("marketplace", "Marketplace", "/marketplace", "package", "Buy from and sell to members"),
    s("financial-services", "Financial services", "/financial-services", "briefcase", "Loans and financial help for your business"),
    s("visitors", "Visitors", "/visitors", "user", "Guests you invite to BECCI meetings"),
  ] },
  { id: "people", label: "Meet members", icon: "users", line: "Messages, meetings, chapters and community", services: [
    s("messages", "Messages", "/messages", "message", "Chat with members one to one", true),
    s("meetings", "Meetings & events", "/meetings", "calendar", "1:1 meetings and chapter events", true),
    s("chapters", "Chapters", "/chapters", "map-pin", "Your chapter and its members"),
    s("community", "Community", "/community", "message", "Find members and connect"),
    s("connections", "Connections", "/connections", "link", "Members you are connected with"),
    s("networking", "Networking", "/networking", "users", "Connection requests and introductions"),
    s("enquiries", "Enquiries", "/enquiries", "mail", "Enquiries sent from your Passport"),
  ] },
  { id: "becci", label: "My membership", icon: "id-card", line: "Passport, card, certificate and plans", services: [
    s("passport", "Digital Passport", "/passport", "globe", "Your public business identity", true),
    s("card", "Membership card", "/profile/card", "id-card", "Your digital membership card"),
    s("certificate", "Certificate", "/certificate", "award", "Your membership certificate"),
    s("profile", "Profile & membership", "/profile", "user", "Your details and membership status"),
    s("upgrade", "Membership plans", "/upgrade", "award", "Renew or change your plan"),
    s("verification", "Verification", "/verification", "shield", "KYC and business verification"),
    s("presence", "Digital presence", "/presence", "globe", "How your business shows online"),
    s("impact", "Impact Ledger", "/impact", "check-circle", "Business you have given and received"),
    s("growth", "Growth Tracker", "/growth-tracker", "award", "Your progress over the year"),
    s("refer", "Invite to BECCI", "/refer", "share", "Invite someone to join"),
  ] },
  { id: "learn", label: "Learn & grow", icon: "graduation-cap", line: "Programmes and innovation", services: [
    s("innovation", "Innovation hub", "/innovation-hub", "graduation-cap", "Programmes, mentors and ideas"),
  ] },
  { id: "help", label: "Help & settings", icon: "info", line: "Support, notifications and privacy", services: [
    s("support", "Support", "/support", "info", "Ask the BECCI Secretariat for help", true),
    s("notifications", "Updates", "/notifications", "bell", "Announcements and alerts"),
    s("settings", "Settings", "/settings", "sliders", "Account, privacy and alerts"),
  ] },
];

export const ALL_SERVICES: Service[] = SERVICE_CATEGORIES.flatMap((c) => c.services);
export const serviceFor = (path: string): Service | undefined => {
  const p = path.split("?")[0];
  return [...ALL_SERVICES].sort((a, b) => b.href.length - a.href.length).find((x) => p === x.href || p.startsWith(`${x.href}/`));
};

// Member app tabs (bottom bar): Discover, Business and Network each gather existing services into sections.
// Profile is the account sheet. Keys refer to services above; a key switched off by the Secretariat is dropped.
export type TabSection = { id: string; title: string; line: string; keys: string[] };
export const TAB_SECTIONS: Record<"discover" | "business" | "network", TabSection[]> = {
  discover: [
    { id: "find", title: "Find work", line: "Tenders, schemes and open requests", keys: ["opportunities", "exchange", "requirements"] },
    { id: "together", title: "Grow together", line: "Leads and joint work with members", keys: ["referrals", "biz-connect", "consortiums", "partnerships"] },
    { id: "programmes", title: "BECCI programmes", line: "Run by the chamber", keys: ["becci-opportunities"] },
  ],
  business: [
    { id: "workspace", title: "Workspace", line: "Your business, catalogue and paperwork", keys: ["businesses", "invoices", "quotes", "marketplace"] },
    { id: "support", title: "Support for your business", line: "Finance and guests", keys: ["financial-services", "visitors"] },
    { id: "growth", title: "Growth", line: "Your record and how you show online", keys: ["impact", "growth", "presence", "innovation"] },
  ],
  network: [
    { id: "talk", title: "Conversations", line: "Messages and enquiries", keys: ["messages", "enquiries"] },
    { id: "meet", title: "Meet", line: "1:1 meetings and chapter events", keys: ["meetings", "chapters"] },
    { id: "people", title: "People", line: "Find members and grow your network", keys: ["community", "connections", "networking"] },
    { id: "identity", title: "Your identity", line: "What other members see", keys: ["passport"] },
  ],
};
export const tabSections = (tab: keyof typeof TAB_SECTIONS, isOff: (href: string) => boolean) =>
  TAB_SECTIONS[tab].map((sec) => ({ ...sec, services: sec.keys.map((k) => ALL_SERVICES.find((x) => x.key === k)).filter((x): x is Service => !!x && !isOff(x.href)) })).filter((sec) => sec.services.length);
