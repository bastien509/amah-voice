// npx tsx tests/patterns.test.mts — page-rule matching used by the widget settings.
import { matchesPattern as m } from "../src/lib/widget-settings.ts";
const cases: [string, string, string, boolean][] = [
  ["/", "/", "", true],
  ["/", "/pricing", "", false],
  ["/signup", "/signup/", "", true],
  ["/blog/*", "/blog/post-1", "", true],
  ["/blog/*", "/blog", "", false],
  ["*checkout*", "/shop/checkout/step2", "", true],
  ["/admincp*", "/admincp/users/edit/22677", "", true],
  ["/page?x=1", "/page", "?x=1", true],
  ["/page", "/page", "?x=1", true],
  ["/a.b", "/aXb", "", false],
  ["/PRICING", "/pricing", "", true],
];
let fail = 0;
for (const [pat, path, q, want] of cases) {
  const got = m(pat, path, q);
  if (got !== want) fail++, console.log(`✗ ${pat} vs ${path}${q}: got ${got}, want ${want}`);
}
console.log(`${cases.length - fail}/${cases.length} pattern cases pass`);
process.exit(fail ? 1 : 0);
