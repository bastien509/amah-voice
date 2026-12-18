import { attachmentLabel, aiReadable, mediaKind } from "../src/server/media.ts";
let fail = 0;
const ok = (name: string, cond: boolean) => (cond ? console.log("✓", name) : (fail++, console.log("✗", name)));
ok("photo kind", mediaKind("image/jpeg") === "image" && mediaKind("application/pdf") === "file" && mediaKind("audio/ogg") === "audio");
ok("labels", attachmentLabel({ kind: "image", name: null }) === "📷 Photo" && attachmentLabel({ kind: "file", name: "receipt.pdf" }) === "📄 receipt.pdf");
ok("AI reads photos and PDFs only", aiReadable("image/jpeg") && aiReadable("application/pdf") && !aiReadable("image/heic") && !aiReadable("audio/ogg"));
console.log(fail ? `${fail} failed` : "all passed");
process.exit(fail ? 1 : 0);
