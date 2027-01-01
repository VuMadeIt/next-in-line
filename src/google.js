// Everything that talks to Google: YouTube, plus one Google Sheet and one Drive folder.
const at = (env, key, real) => env[key] ?? real;

const nap = (ms) => new Promise((r) => setTimeout(r, ms));

// One request. `tries` is how often to repeat it if Google has a hiccup: only safe when doing it twice changes nothing.
async function send(url, options, tries = 1) {
  for (let n = 1; ; n++) {
    let res, text, problem;
    try { res = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) }); text = await res.text(); }
    catch (e) { problem = new Error(`Couldn't reach Google (${e.cause?.code ?? e.message})`); }
    if (n < tries && (problem || res.status >= 500)) { await nap(1500 * n); continue; }
    if (problem) throw problem;
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { /* Google sometimes answers errors with a web page */ }
    return { res, data };
  }
}

export async function signIn(env, refreshToken) {
  if (!refreshToken) throw new Error("Missing a sign-in. Run: npm run connect");
  const { res, data } = await send(at(env, "TOKEN_URL", "https://oauth2.googleapis.com/token"), {
    method: "POST",
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, grant_type: "refresh_token", refresh_token: refreshToken }),
  }, 3);
  if (data.error === "invalid_grant") throw new Error("Google sign-in expired or was removed. Run npm run connect again.");
  if (!res.ok || !data.access_token) throw new Error(`Google sign-in said: ${data.error_description ?? data.error ?? res.status}`);
  return data.access_token;
}

async function call(token, method, url, body, type = "application/json", tries = method === "GET" ? 3 : 1) {
  const { res, data } = await send(url, { method, headers: { authorization: `Bearer ${token}`, ...(body && { "content-type": type }) }, body: type === "application/json" && body ? JSON.stringify(body) : body }, tries);
  if (!res.ok) throw Object.assign(new Error(`Google said ${res.status}: ${data.error?.message ?? "no reason given"}`), { status: res.status, reason: data.error?.errors?.[0]?.reason });
  return data;
}

export function youtube(env, token) {
  const api = at(env, "YOUTUBE_API", "https://www.googleapis.com/youtube/v3");
  const upload = at(env, "YOUTUBE_UPLOAD", "https://www.googleapis.com/upload/youtube/v3");
  return {
    // Which channel did you sign in as?
    async channel() {
      const c = (await call(token, "GET", `${api}/channels?part=snippet,status&mine=true`)).items?.[0];
      if (!c) throw new Error("This Google account has no YouTube channel. Run npm run connect and pick your channel.");
      return { id: c.id, name: c.snippet.customUrl ? `${c.snippet.title}, ${c.snippet.customUrl}` : c.snippet.title, verified: c.status?.longUploadsStatus === "allowed" };
    },
    async subscribers(pageToken, list = "myRecentSubscribers") {
      const d = await call(token, "GET", `${api}/subscriptions?part=snippet,subscriberSnippet&${list}=true&maxResults=50${pageToken ? `&pageToken=${pageToken}` : ""}`);
      return { next: d.nextPageToken, total: d.pageInfo?.totalResults, people: (d.items ?? []).filter((i) => i.subscriberSnippet?.channelId).map((i) => {
        const t = i.subscriberSnippet.thumbnails ?? {};
        return { id: i.subscriberSnippet.channelId, name: i.subscriberSnippet.title, avatar: (t.high ?? t.medium ?? t.default)?.url, at: Date.parse(i.snippet.publishedAt) };
      }) };
    },
    // Everyone who commented lately. This list is up to date within seconds, unlike the subscriber list.
    async commenters(id) {
      const d = await call(token, "GET", `${api}/commentThreads?part=snippet&videoId=${encodeURIComponent(id)}&order=time&maxResults=100`);
      return (d.items ?? []).map((i) => i.snippet.topLevelComment.snippet).filter((c) => c.authorChannelId?.value)
        .map((c) => ({ id: c.authorChannelId.value, name: c.authorDisplayName, avatar: c.authorProfileImageUrl?.replace(/=s\d+-/, "=s800-") }));
    },
    // Can YouTube see that one particular channel subscribes to mine? Throws if their subscriptions are private.
    async subscribed(them, me) {
      const i = (await call(token, "GET", `${api}/subscriptions?part=snippet&channelId=${them}&forChannelId=${me}`)).items?.[0];
      return i && Date.parse(i.snippet.publishedAt);
    },
    async video(id) {
      const v = (await call(token, "GET", `${api}/videos?part=snippet,statistics&id=${encodeURIComponent(id)}`)).items?.[0];
      if (!v) throw new Error(`Can't find video "${id}". Check videoId in config.json`);
      return v;
    },
    // Swap the title and leave everything else exactly as it was.
    // YouTube wipes or resets whatever isn't sent back.
    async retitle(id, old, title) {
      const snippet = { title, categoryId: old.categoryId, description: old.description ?? "" };
      for (const k of ["tags", "defaultLanguage", "defaultAudioLanguage"]) if (old[k]) snippet[k] = old[k];
      await call(token, "PUT", `${api}/videos?part=snippet`, { id, snippet }, undefined, 2);
    },
    thumbnail: (id, jpeg) => call(token, "POST", `${upload}/thumbnails/set?videoId=${id}&uploadType=media`, jpeg, "image/jpeg", 2),
  };
}

const text = (v) => ({ userEnteredValue: { stringValue: String(v) } }); // never a formula, whatever someone names their channel
const link = (url, label) => ({ userEnteredValue: { formulaValue: `=HYPERLINK("${url}","${label}")` } });
const row = (...values) => ({ values });

export function records(env, token) {
  const sheets = at(env, "SHEETS_API", "https://sheets.googleapis.com/v4/spreadsheets");
  const drive = at(env, "DRIVE_API", "https://www.googleapis.com/drive/v3");
  const upload = at(env, "DRIVE_UPLOAD", "https://www.googleapis.com/upload/drive/v3");
  return {
    // Makes the sheet and picture folder on the first run. Anyone with the link can look, nobody can edit.
    async create() {
      const head = (id, title, widths, ...cols) => ({ properties: { sheetId: id, title, gridProperties: { frozenRowCount: 1 } }, data: [{ rowData: [row(...cols.map(text))], columnMetadata: widths.map((pixelSize) => ({ pixelSize })) }] });
      const s = await call(token, "POST", sheets, { properties: { title: "Everyone who has been on this thumbnail" }, sheets: [head(2, "In line", [80, 260, 290, 180], "Place", "Name", "Check my channel at (Toronto time)", "Your picture"), head(1, "Had their turn", [80, 260, 200, 100, 140], "Number", "Name", "Started (Toronto time)", "Views then", "Your picture")] });
      const f = await call(token, "POST", `${drive}/files?fields=id`, { name: "Latest subscriber proof", mimeType: "application/vnd.google-apps.folder" });
      for (const id of [s.spreadsheetId, f.id]) await call(token, "POST", `${drive}/files/${id}/permissions`, { role: "reader", type: "anyone" });
      return { sheet: s.spreadsheetId, folder: f.id };
    },
    async savePicture(folder, name, jpeg) {
      const mark = "picture-" + crypto.randomUUID();
      const body = Buffer.concat([
        Buffer.from(`--${mark}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [folder] })}\r\n--${mark}\r\ncontent-type: image/jpeg\r\n\r\n`), jpeg, Buffer.from(`\r\n--${mark}--`)]);
      const f = await call(token, "POST", `${upload}/files?uploadType=multipart&fields=id`, body, `multipart/related; boundary=${mark}`);
      return `https://drive.google.com/file/d/${f.id}/view`;
    },
    addTurn: (sheet, t) => call(token, "POST", `${sheets}/${sheet}:batchUpdate`, { requests: [{ appendCells: { sheetId: 1, fields: "userEnteredValue", rows: [row({ userEnteredValue: { numberValue: t.number } }, text(t.name), text(t.from), { userEnteredValue: { numberValue: t.views } }, link(t.picture, "see it and save it"))] } }] }),
    showLine: (sheet, queue, when) => call(token, "POST", `${sheets}/${sheet}:batchUpdate`, { requests: [
      { updateCells: { range: { sheetId: 2, startRowIndex: 0, startColumnIndex: 0, endColumnIndex: 4 }, fields: "userEnteredValue" } },
      { appendCells: { sheetId: 2, fields: "userEnteredValue", rows: [row(...["Place", "Name", "Check my channel at (Toronto time)", "Your picture"].map(text)), ...queue.slice(0, 5000).map((p, i) => row({ userEnteredValue: { numberValue: i + 1 } }, text(p.name), text(when(i)), p.card ? link(p.card, "see it and save it") : text("being made")))] } },
    ] }),
  };
}
