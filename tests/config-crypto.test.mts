// JWT_SECRET=x npx tsx tests/config-crypto.test.mts — secret settings encryption round-trip.
process.env.JWT_SECRET ||= "unit-test-secret";
const { __crypto } = await import("../src/server/config.ts");
let fail = 0;
const secret = "sk-ant-api03-EXAMPLE-not-a-real-key";
const enc = __crypto.encrypt(secret);
if (enc.includes(secret) || !enc.startsWith("v1:")) fail++, console.log("✗ ciphertext must not contain the secret");
if (__crypto.decrypt(enc) !== secret) fail++, console.log("✗ round-trip failed");
if (__crypto.encrypt(secret) === enc) fail++, console.log("✗ each encryption should use a fresh IV");
const tampered = enc.slice(0, -4) + (enc.endsWith("A") ? "BBBB" : "AAAA");
try {
  __crypto.decrypt(tampered);
  fail++, console.log("✗ tampered value should be rejected");
} catch {}
console.log(`${4 - fail}/4 encryption checks pass`);
process.exit(fail ? 1 : 0);
