"use server";
// Gallery (L1/L2) and documents (I1). Files stay private (owner preview only) until file checking exists. Audited.
import { randomBytes } from "node:crypto";
import { saveBusinessData } from "@/lib/save-json";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { ownBusiness } from "@/lib/business-server";
import { DEFAULT_ALBUMS, MAX_DOCUMENTS, MAX_PHOTOS_TOTAL, youtubeVideo, type Album, type BizData, type BizDocument } from "@/lib/business";
import { normaliseLink } from "@/lib/presence";

type V = "public" | "members" | "private";
const VIS: V[] = ["public", "members", "private"];
const vis = (v: unknown, d: V): V => (VIS.includes(v as V) ? (v as V) : d);
const id = () => randomBytes(6).toString("hex");
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

async function load(bizId: string) {
  const me = await requireMember();
  const b = await ownBusiness(me.id, bizId);
  if (!b || b.archivedAt) redirect("/businesses");
  return { me, b };
}
async function save(me: { id: string }, bizId: string, base: string, d: BizData, action: string) {
  await saveBusinessData(bizId, base, d);
  await audit(me.id, action, `business ${bizId}`);
  revalidatePath(`/businesses/${bizId}`, "layout");
}
export async function albumsOf(d: BizData): Promise<Album[]> {
  return d.albums?.length ? d.albums : DEFAULT_ALBUMS.map((name) => ({ id: name.toLowerCase(), name, video: "", vis: "public" as V, photos: [] }));
}
async function ownedDocs(memberId: string, ids: string[], kind: string) {
  const rows = ids.length ? await db.document.findMany({ where: { id: { in: ids }, memberId, kind }, select: { id: true } }) : [];
  return new Set(rows.map((r) => r.id));
}

/** L1 "Upload photos": attach uploaded gallery_photo documents to an album. */
export async function addPhotos(bizId: string, albumId: string, docIds: string[]) {
  const { me, b } = await load(bizId);
  const albums = await albumsOf(b.d);
  const total = albums.reduce((n, a) => n + a.photos.length, 0);
  const ok = await ownedDocs(me.id, (docIds ?? []).slice(0, MAX_PHOTOS_TOTAL - total), "gallery_photo");
  const target = albums.find((a) => a.id === albumId) ?? albums[0];
  target.photos.push(...[...ok].map((doc) => ({ doc, caption: "", vis: target.vis })));
  await save(me, b.id, b.data, { ...b.d, albums }, "gallery.upload");
  return { ok: true as const, added: ok.size };
}
export async function setPhotoVisibility(bizId: string, doc: string, v: V) {
  const { me, b } = await load(bizId);
  const albums = (await albumsOf(b.d)).map((a) => ({ ...a, photos: a.photos.map((p) => (p.doc === doc ? { ...p, vis: vis(v, p.vis) } : p)) }));
  await save(me, b.id, b.data, { ...b.d, albums }, "gallery.photo_visibility");
}
export async function createAlbum(bizId: string) {
  const { me, b } = await load(bizId);
  const albums = await albumsOf(b.d);
  if (albums.length >= 20) return;
  const a: Album = { id: id(), name: "New album", video: "", vis: "public", photos: [] };
  await save(me, b.id, b.data, { ...b.d, albums: [...albums, a] }, "gallery.album_create");
  redirect(`/businesses/${b.id}/gallery/${a.id}`);
}
/** L2 album detail: name, captions, video link, visibility. */
export async function saveAlbum(bizId: string, albumId: string, input: { name: string; video: string; vis: string; captions: Record<string, string>; remove: string[] }) {
  const { me, b } = await load(bizId);
  const albums = await albumsOf(b.d);
  const a = albums.find((x) => x.id === albumId);
  if (!a) redirect(`/businesses/${b.id}/gallery`);
  const name = clean(input.name, 60);
  if (name.length < 2) return { errors: { name: "Enter an album name." } as Record<string, string> };
  const video = youtubeVideo(String(input.video ?? ""));
  if (video === null) return { errors: { video: "Enter a YouTube video link, e.g. youtube.com/watch?v=… or youtu.be/…" } as Record<string, string> };
  const remove = new Set(input.remove ?? []);
  Object.assign(a!, { name, video, vis: vis(input.vis, a!.vis), photos: a!.photos.filter((p) => !remove.has(p.doc)).map((p) => ({ ...p, caption: clean(input.captions?.[p.doc] ?? p.caption, 120) })) });
  await save(me, b.id, b.data, { ...b.d, albums }, "gallery.album_save");
  redirect(`/businesses/${b.id}/gallery`);
}
export async function deleteAlbum(bizId: string, albumId: string) {
  const { me, b } = await load(bizId);
  const albums = (await albumsOf(b.d)).filter((a) => a.id !== albumId);
  await save(me, b.id, b.data, { ...b.d, albums }, "gallery.album_delete");
  redirect(`/businesses/${b.id}/gallery`);
}

/** I1 documents and rate cards: uploaded PDF (≤20 MB) or a link. */
export async function addDocument(bizId: string, input: { doc?: string; title: string; size?: number; url?: string }) {
  const { me, b } = await load(bizId);
  const docs = b.d.documents ?? [];
  if (docs.length >= MAX_DOCUMENTS) return { error: `You can add up to ${MAX_DOCUMENTS} documents.` };
  const title = clean(input.title, 100);
  let entry: BizDocument;
  if (input.url !== undefined) {
    const n = normaliseLink("other", String(input.url));
    if ("error" in n) return { error: "Enter a valid link, e.g. https://example.in/rate-card" };
    if (title.length < 2) return { error: "Give the link a name." };
    entry = { id: id(), title, url: n.url, at: new Date().toISOString(), vis: "members" };
  } else {
    const ok = await ownedDocs(me.id, [String(input.doc ?? "")], "business_document");
    if (!ok.size) return { error: "Upload failed. Try again." };
    entry = { id: id(), title: title || "Document.pdf", doc: String(input.doc), size: Math.max(0, Number(input.size) || 0), at: new Date().toISOString(), vis: "members" };
  }
  await save(me, b.id, b.data, { ...b.d, documents: [...docs, entry] }, "documents.add");
  return { ok: true as const };
}
export async function setDocumentVisibility(bizId: string, docId: string, v: V) {
  const { me, b } = await load(bizId);
  await save(me, b.id, b.data, { ...b.d, documents: (b.d.documents ?? []).map((x) => (x.id === docId ? { ...x, vis: vis(v, x.vis) } : x)) }, "documents.visibility");
}
export async function removeDocument(bizId: string, docId: string) {
  const { me, b } = await load(bizId);
  await save(me, b.id, b.data, { ...b.d, documents: (b.d.documents ?? []).filter((x) => x.id !== docId) }, "documents.remove");
}
