// Website paths that have an app screen. Links stored in the database (notifications) use website paths;
// inside the app they open the app screen instead. Anything not listed opens the website page as before.
const MAP: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^\/invoices\/?$/, () => "/m/business/invoices"],
  [/^\/invoices\/new\/?$/, () => "/m/business/invoice/new"],
  [/^\/invoices\/(?!new|settings|customers|reports)([A-Za-z0-9_-]+)\/?$/, (m) => `/m/business/invoices/${m[1]}`],
  [/^\/quotes\/?$/, () => "/m/business/quotes"],
  [/^\/quotes\/(?!new)([A-Za-z0-9_-]+)\/?$/, (m) => `/m/business/quotes/${m[1]}`],
  [/^\/notifications\/?$/, () => "/m/notifications"],
  [/^\/requirements\/?$/, () => "/m/requirements"],
  [/^\/dashboard\/?$/, () => "/m"],
];

export function appHref(href: string) {
  if (!href.startsWith("/")) return href;
  const [path, rest = ""] = href.split(/(?=[?#])/);
  for (const [re, to] of MAP) { const m = path.match(re); if (m) return to(m) + rest; }
  return href;
}
