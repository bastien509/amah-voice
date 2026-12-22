// npx tsx tests/effects.test.mts — React effects always have a block body.
// A one-line effect returns whatever its expression returns, and React calls that value as the cleanup when the
// component goes away. Browsers change what DOM methods return: scrollIntoView now returns a Promise in Chrome,
// which crashed the dashboard when leaving the AI agent page ("This page couldn't load").
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const files: string[] = [];
(function walk(dir: string) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f)) files.push(p);
  }
})("src");

// useEffect / useLayoutEffect whose callback is an arrow without a block body, or a function passed by name.
const oneLine = /\buse(?:Layout)?Effect\(\s*(?:\([^)]*\)\s*=>(?!\s*\{)|[A-Za-z_$][\w$]*\s*,)/g;
const found = files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(oneLine)].map((m) => `${f}: ${m[0]}`));
const passedByName = found.filter((x) => !x.includes("=>"));

let fail = 0;
const ok = (name: string, cond: boolean, detail = "") => (cond ? console.log("✓", name) : (fail++, console.log("✗", name, detail)));
ok(`no one-line effects in ${files.length} files`, found.length === passedByName.length, found.filter((x) => x.includes("=>")).join("\n"));
// A function passed by name is the same risk: a later change to it can return a value.
ok("no effect is a function passed by name", passedByName.length === 0, passedByName.join("\n"));
console.log(fail ? `${fail} failed` : "all passed");
process.exit(fail ? 1 : 0);
