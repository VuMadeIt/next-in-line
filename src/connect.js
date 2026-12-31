// Run once on your own computer: npm run connect
// Signs you in to Google twice (channel, then sheet) and puts the results straight into GitHub secrets.
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { spawnSync, spawn } from "node:child_process";

const { id, secret } = keyFile() ?? await typed();
const saved = { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret };

for (const [key, scope, what] of [
  ["YOUTUBE_REFRESH_TOKEN", "https://www.googleapis.com/auth/youtube.force-ssl", "Pick the CHANNEL your video is on"],
  ["SHEET_REFRESH_TOKEN", "https://www.googleapis.com/auth/drive.file", "Pick the Google account that should own the sheet"],
]) saved[key] = await signIn(scope, what);

const hasGh = spawnSync("gh", ["auth", "status"]).status === 0;
if (hasGh && Object.entries(saved).every(([k, v]) => spawnSync("gh", ["secret", "set", k], { input: v }).status === 0)) {
  console.log("\nDone. All four secrets are in GitHub.");
} else {
  fs.writeFileSync(".env.local", Object.entries(saved).map(([k, v]) => `${k}=${v}`).join("\n") + "\n", { mode: 0o600 });
  console.log("\nCouldn't reach GitHub, so the four values are in .env.local. Add each one under Settings, Secrets and variables, Actions, then delete the file. Don't show it on camera.");
}
process.exit(0);

function signIn(scope, what) {
  return new Promise((resolve, reject) => {
    const state = crypto.randomUUID(), verifier = crypto.randomBytes(48).toString("base64url");
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      if (!url.searchParams.has("state")) return res.writeHead(404).end();
      if (url.searchParams.get("state") !== state || !url.searchParams.get("code")) { res.end("That didn't work. Close this and run npm run connect again."); return reject(new Error("Sign-in was cancelled")); }
      const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: id, client_secret: secret, code: url.searchParams.get("code"), code_verifier: verifier, grant_type: "authorization_code", redirect_uri: back }) });
      const t = await r.json();
      res.end(t.refresh_token ? "Connected. Go back to your terminal." : "Google said no. Check your terminal.");
      server.close();
      if (t.refresh_token && !t.scope?.includes(scope)) return reject(new Error("You signed in but left the permission box unticked. Run npm run connect again and tick it."));
      if (t.refresh_token && scope.includes("youtube")) {
        const c = await (await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { authorization: `Bearer ${t.access_token}` } })).json();
        if (!c.items?.[0]) return reject(new Error(c.error?.message ?? "That account has no YouTube channel. Run npm run connect again and pick your channel."));
        console.log(`Signed in as the channel "${c.items[0].snippet.title}" (${c.items[0].snippet.customUrl ?? c.items[0].id}). If that's the wrong one, run npm run connect again.`);
      }
      t.refresh_token ? resolve(t.refresh_token) : reject(new Error(t.error_description ?? "No long-lived sign-in came back"));
    });
    let back;
    server.listen(0, "127.0.0.1", () => {
      back = `http://127.0.0.1:${server.address().port}`;
      const link = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: id, redirect_uri: back, response_type: "code", scope, state, access_type: "offline", prompt: "consent select_account", code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" });
      console.log(`\n${what}:\n${link}\n`);
      const [cmd, args] = process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", link]] : [process.platform === "darwin" ? "open" : "xdg-open", [link]];
      spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
    });
  });
}

// The key you downloaded from Google Cloud: the newest client_secret file here or in Downloads.
function keyFile() {
  const found = [".", path.join(os.homedir(), "Downloads")].flatMap((dir) => {
    try { return fs.readdirSync(dir).filter((f) => /^client_secret.*\.json$/i.test(f)).map((f) => path.join(dir, f)); } catch { return []; }
  }).map((f) => ({ f, at: fs.statSync(f).mtimeMs })).sort((x, y) => y.at - x.at);
  for (const { f } of found) {
    try {
      const { installed } = JSON.parse(fs.readFileSync(f, "utf8"));
      if (installed?.client_id && installed.client_secret && /^next-in-line/.test(installed.project_id ?? "")) { console.log(`Using the key in ${f}. Delete that file once this is done.`); return { id: installed.client_id, secret: installed.client_secret }; }
    } catch { /* not a key file */ }
  }
}

async function typed() {
  const ask = readline.createInterface({ input: process.stdin, output: process.stdout });
  const id = (await ask.question("Client ID: ")).trim();
  const secret = (await ask.question("Client secret: ")).trim();
  ask.close();
  return { id, secret };
}
