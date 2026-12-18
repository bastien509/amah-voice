// npx tsx tests/normalize.test.mts — grouping of unanswered questions.
import { normalizeQuestion as n } from "../src/lib/normalize-question.ts";
const same: [string, string][] = [
  ["How do I pay with MonCash?", "how do i pay with moncash"],
  ["Èske nou aksepte MonCash ?", "eske nou aksepte moncash"],
  ["  What   are your HOURS!!! ", "what are your hours"],
];
let fail = 0;
for (const [a, want] of same) if (n(a) !== want) fail++, console.log(`✗ "${a}" -> "${n(a)}", want "${want}"`);
if (n("How do I pay with MonCash?") !== n("how do I pay with moncash")) fail++, console.log("✗ case/punctuation variants should group");
console.log(`${same.length + 1 - fail}/${same.length + 1} normalize cases pass`);
process.exit(fail ? 1 : 0);
