// Generates the BECCI organisational seal (transparent PNG) used on membership certificates.
// Structure follows BECCI's circular stamp: two rings, the organisation name around the outer ring, the BECCI logo
// in the centre and a small star at the bottom (no city name). The ink look (uneven density, slight spread, broken
// edges) is produced with SVG noise filters and rendered once in headless Chromium.
// Usage: node scripts/assets/make-seal.cjs  → public/brand/becci-seal.png (1200 px) + src/lib/pdf/assets/becci-seal.png
const { chromium } = require("playwright");
const fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, "../..");
const logo = fs.readFileSync(path.join(root, "public/brand/becci-logo-navy.svg"), "utf8")
  .replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/fill="[^"]*"/g, 'fill="#000"').replace(/stroke="[^"]*"/g, 'stroke="#000"');
const cinzel = fs.readFileSync(path.join(root, "src/lib/pdf/fonts/Cinzel-SemiBold.ttf")).toString("base64");
const INK = "#1c2b55"; // blue-black stamp ink
const S = 1200, c = S / 2;
const TEXT = "BAHUJAN ENTREPRENEURS CHAMBER FOR COMMERCE & INDUSTRY";
const html = `<!doctype html><html><head><style>
@font-face{font-family:Cinzel;src:url(data:font/ttf;base64,${cinzel})}html,body{margin:0;background:transparent}
</style></head><body>
<svg id="seal" xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
 <defs>
  <path id="ring" d="M ${c},${c + 452} a 452,452 0 1,1 0,-904 a 452,452 0 1,1 0,904" />
  <filter id="ink" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
   <!-- ragged edges -->
   <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="7" result="warp"/>
   <feDisplacementMap in="SourceGraphic" in2="warp" scale="5" xChannelSelector="R" yChannelSelector="G" result="rough"/>
   <!-- slight ink spread -->
   <feGaussianBlur in="rough" stdDeviation="0.9" result="spread"/>
   <feComponentTransfer in="spread" result="edge"><feFuncA type="linear" slope="1.6" intercept="-0.12"/></feComponentTransfer>
   <!-- uneven pressure: broad patches -->
   <feTurbulence type="fractalNoise" baseFrequency="0.006" numOctaves="2" seed="3" result="press"/>
   <feColorMatrix in="press" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.75" result="pressA"/>
   <!-- fine paper grain where ink did not take -->
   <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="11" result="grain"/>
   <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.6 2.25" result="grainA"/>
   <feComposite in="pressA" in2="grainA" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result="mask"/>
   <feComposite in="edge" in2="mask" operator="in" result="inked"/>
   <feFlood flood-color="${INK}" result="col"/>
   <feComposite in="col" in2="inked" operator="in"/>
  </filter>
 </defs>
 <g filter="url(#ink)" transform="rotate(-4 ${c} ${c})">
  <circle cx="${c}" cy="${c}" r="560" fill="none" stroke="#000" stroke-width="15"/>
  <circle cx="${c}" cy="${c}" r="545" fill="none" stroke="#000" stroke-width="4"/>
  <circle cx="${c}" cy="${c}" r="372" fill="none" stroke="#000" stroke-width="4"/>
  <circle cx="${c}" cy="${c}" r="360" fill="none" stroke="#000" stroke-width="12"/>
  <text font-family="Cinzel" font-weight="600" font-size="76" letter-spacing="3.2" fill="#000">
   <textPath id="tp" href="#ring" startOffset="0">${TEXT.replace(/&/g, "&amp;")}</textPath>
  </text>
  <path transform="translate(${c} ${c + 452}) rotate(0)" d="M0,-40 L11.8,-12.4 L41.6,-12.4 L17.6,5.6 L26.4,34.8 L0,17.6 L-26.4,34.8 L-17.6,5.6 L-41.6,-12.4 L-11.8,-12.4 Z" fill="#000"/>
  <g transform="translate(${c - 250} ${c - 61}) scale(${500 / 427.4})">${logo}</g>
 </g>
</svg>
<script>
// Fit the ring text exactly between the start and the star: measure, then set letter-spacing so the text spans the ring
// minus a gap at the bottom for the star.
document.fonts.ready.then(() => {
  const tp = document.getElementById("tp"), t = tp.parentNode, ring = document.getElementById("ring");
  const L = ring.getTotalLength(), gap = 300; // arc length kept clear for the star at the bottom
  const n = ${TEXT.length};
  t.setAttribute("letter-spacing", "0");
  const w0 = t.getComputedTextLength();
  const ls = (L - gap - w0) / (n - 1);
  t.setAttribute("letter-spacing", String(ls));
  // The ring path starts at 6 o'clock (where the star sits) and runs clockwise, so the text starts half a gap later.
  tp.setAttribute("startOffset", String(gap / 2));
  window.__ready = true;
});
</script></body></html>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: S, height: S }, deviceScaleFactor: 1 });
  await p.setContent(html); await p.waitForFunction(() => window.__ready === true);
  const buf = await p.locator("#seal").screenshot({ omitBackground: true });
  fs.mkdirSync(path.join(root, "src/lib/pdf/assets"), { recursive: true });
  for (const out of ["public/brand/becci-seal.png", "src/lib/pdf/assets/becci-seal.png"]) fs.writeFileSync(path.join(root, out), buf);
  await b.close(); console.log("seal written", buf.length);
})();
