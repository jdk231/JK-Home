import { randomBytes } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { readConfig } from "./config";
import { Store } from "./store";
import { hashPassword, usernameSchema } from "./auth";
process.umask(0o077);
const store = new Store(readConfig().dataDir);
try {
  const [command, username] = process.argv.slice(2);
  if (command === "backup") console.log(store.backup());
  else if (command === "restore") {
    if (!username || statSync(username).size > 5_000_000) throw new Error("Specify a JSON backup file smaller than 5 MB.");
    const input: unknown = JSON.parse(readFileSync(username, "utf8"));
    store.backup();
    console.log(`Restored ${store.restore(input)} records. Accounts are unchanged.`);
  }
  else if (command === "reset-password") {
    const account = store.account(usernameSchema.parse(username));
    if (!account) throw new Error("That household account does not exist.");
    const password = randomBytes(18).toString("base64url");
    store.changePassword(account.id, await hashPassword(password));
    console.log(`Temporary password for ${account.username}: ${password}\nAll previous sessions for this account have been signed out. Change this password in Settings after signing in.`);
  } else throw new Error("Usage: node dist/server/admin.js backup | restore FILE | reset-password USERNAME");
} catch (e) { console.error(e instanceof Error ? e.message : "Command failed."); process.exitCode = 1; }
finally { store.close(); }
