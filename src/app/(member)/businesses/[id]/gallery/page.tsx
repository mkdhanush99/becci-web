// Figma L1 · Gallery and portfolio (12:927 desktop, 37:3257 mobile).
import { loadBiz } from "../load";
import { albumsOf } from "./actions";
import { GalleryView } from "./GalleryView";

export const metadata = { title: "Gallery · BECCI Digital Passport" };

export default async function Gallery({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const { b, crumb } = await loadBiz(params, searchParams);
  const albums = await albumsOf(b.d);
  return <GalleryView bizId={b.id} crumb={crumb("Gallery")} albums={albums.map((a) => ({ id: a.id, name: a.name, photos: a.photos }))} />;
}
