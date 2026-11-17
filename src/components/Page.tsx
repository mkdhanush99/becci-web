export default function Page({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <>
      <section className="bg-navy py-12 text-white">
        <div className="wrap"><h1 className="text-3xl text-white sm:text-4xl">{title}</h1>{intro && <p className="mt-3 max-w-3xl text-white/80">{intro}</p>}</div>
      </section>
      <div className="wrap py-10">{children}</div>
    </>
  );
}
