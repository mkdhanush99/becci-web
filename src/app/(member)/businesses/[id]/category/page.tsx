// Figma G3 · Category, hierarchical, multi (34:998 desktop, 11:1041 mobile).
import { loadBiz } from "../load";
import { CategoryForm } from "./CategoryForm";

export default async function Category({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const { b, setup, crumb } = await loadBiz(params, searchParams);
  return <CategoryForm id={b.id} setup={setup} crumb={crumb("Category")} initial={b.d.categories ?? []} suggested={b.d.suggested ?? ""} />;
}
