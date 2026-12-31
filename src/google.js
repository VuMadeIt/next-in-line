// Everything that talks to Google: YouTube, plus one Google Sheet and one Drive folder.
const at = (env, key, real) => env[key] ?? real;

export async function signIn(env, refreshToken) {
  if (!refreshToken) throw new Error("Missing a sign-in. Run: npm run connect");
  const res = await fetch(at(env, "TOKEN_URL", "https://oauth2.googleapis.com/token"), {
    method: "POST",
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, grant_type: "refresh_token", refresh_token: refreshToken }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Google sign-in said: ${data.error_description ?? data.error}`);
  return data.access_token;
}

async function call(token, method, url, body, type = "application/json") {
  const res = await fetch(url, { method, headers: { authorization: `Bearer ${token}`, ...(body && { "content-type": type }) }, body: type === "application/json" && body ? JSON.stringify(body) : body });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw Object.assign(new Error(`Google said ${res.status}: ${data.error?.message ?? "no reason given"}`), { status: res.status, reason: data.error?.errors?.[0]?.reason });
  return data;
}

export function youtube(env, token) {
  const api = at(env, "YOUTUBE_API", "https://www.googleapis.com/youtube/v3");
  const upload = at(env, "YOUTUBE_UPLOAD", "https://www.googleapis.com/upload/youtube/v3");
  return {
    async subscribers(pageToken) {
      const d = await call(token, "GET", `${api}/subscriptions?part=snippet,subscriberSnippet&myRecentSubscribers=true&maxResults=50${pageToken ? `&pageToken=${pageToken}` : ""}`);
      return { next: d.nextPageToken, people: (d.items ?? []).map((i) => {
        const t = i.subscriberSnippet.thumbnails ?? {};
        return { id: i.subscriberSnippet.channelId, name: i.subscriberSnippet.title, avatar: (t.high ?? t.medium ?? t.default)?.url, at: Date.parse(i.snippet.publishedAt) };
      }) };
    },
    async video(id) {
      const v = (await call(token, "GET", `${api}/videos?part=snippet,statistics&id=${id}`)).items?.[0];
      if (!v) throw new Error(`Can't find video "${id}". Check videoId in config.json`);
      return v;
    },
    // Swap the title and leave everything else exactly as it was.
    // YouTube wipes or resets whatever isn't sent back.
    async retitle(id, old, title) {
      const snippet = { title, categoryId: old.categoryId, description: old.description ?? "" };
      for (const k of ["tags", "defaultLanguage", "defaultAudioLanguage"]) if (old[k]) snippet[k] = old[k];
      await call(token, "PUT", `${api}/videos?part=snippet`, { id, snippet });
    },
    thumbnail: (id, jpeg) => call(token, "POST", `${upload}/thumbnails/set?videoId=${id}&uploadType=media`, jpeg, "image/jpeg"),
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
      const head = (id, title, ...cols) => ({ properties: { sheetId: id, title, gridProperties: { frozenRowCount: 1 } }, data: [{ rowData: [row(...cols.map(text))] }] });
      const s = await call(token, "POST", sheets, { properties: { title: "Everyone this video was named after" }, sheets: [head(1, "Had their turn", "Number", "Name", "Started (Toronto time)", "Views then", "Proof"), head(2, "In line", "Place", "Name")] });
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
    addTurn: (sheet, t) => call(token, "POST", `${sheets}/${sheet}:batchUpdate`, { requests: [{ appendCells: { sheetId: 1, fields: "userEnteredValue", rows: [row({ userEnteredValue: { numberValue: t.number } }, text(t.name), text(t.from), { userEnteredValue: { numberValue: t.views } }, link(t.picture, "see it"))] } }] }),
    showLine: (sheet, queue) => call(token, "POST", `${sheets}/${sheet}:batchUpdate`, { requests: [
      { updateCells: { range: { sheetId: 2, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: 2 }, fields: "userEnteredValue" } },
      ...(queue.length ? [{ appendCells: { sheetId: 2, fields: "userEnteredValue", rows: queue.slice(0, 900).map((p, i) => row({ userEnteredValue: { numberValue: i + 1 } }, text(p.name))) } }] : []),
    ] }),
  };
}
