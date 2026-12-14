// Makes a desk key and prints the SQL that stores its hash in D1.
//
//   bun scripts/make-key.js read  "ipad"     (the iPad: reads the desk)
//   bun scripts/make-key.js control "remote" (the remote page: changes it)
//
// The key itself is printed once, here in your terminal, and stored nowhere:
// only its SHA-256 goes into the database. Put it in the link you open,
// after a # so it isn't sent in the address:  https://<your site>/desk/#key=...
import { createHash, randomBytes } from "node:crypto";

const role = process.argv[2] === "control" ? "control" : "read";
const label = (process.argv[3] || role).replace(/'/g, "");
const key = randomBytes(24).toString("base64url"); // 32 characters
const hash = createHash("sha256").update(key).digest("hex");

console.log(`\nKey (${role}): ${key}\n`);
console.log("Store its hash (remote database):");
console.log(`  bunx wrangler d1 execute desk --remote --command "INSERT INTO desk_keys (hash, label, role) VALUES ('${hash}', '${label}', '${role}')"\n`);
