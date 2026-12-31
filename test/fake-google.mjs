// A pretend YouTube, Sheets and Drive, so nothing real gets touched.
import http from "node:http";
export async function fakeGoogle() {
  const g = { units: 0, subs: [], thumbs: [], thumbLimit: Infinity, driveDown: false, channel: { id: "ME", snippet: { title: "Lucas" }, status: { longUploadsStatus: "allowed" } }, break: [], calls: [], comments: [], hidden: [], turns: [], line: [], pictures: [], shared: [],
    video: { id: "VID", snippet: { channelId: "ME", channelTitle: "Lucas", title: "old", categoryId: "22", tags: ["jobs"], defaultLanguage: "en", description: "hello" }, statistics: { viewCount: "1234567" } },
    subscribe(name, at, id = "UC" + name, isPublic = true) { g.subs = g.subs.filter((s) => s.id !== id); g.subs.push({ name, id, at, isPublic }); } };
  const server = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks); const url = new URL(req.url, "http://x"); const p = url.pathname;
    const send = (code, d) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(d)); };
    const fail = (code, message, reason) => send(code, { error: { code, message, errors: [{ reason }] } });
    const json = () => JSON.parse(raw.toString());
    g.calls.push(`${req.method} ${p}`);
    // g.break = [{ on: "PUT /yt/videos", code, reason, message, html, drop, times }]
    const b = g.break.find((x) => `${req.method} ${p}` === x.on && (x.times ?? Infinity) > 0 && (!x.when || x.when(raw)));
    if (b) { b.times = (b.times ?? Infinity) - 1; if (b.drop) return req.socket.destroy(); if (b.html) { res.writeHead(b.code); return res.end("<html>Bad gateway</html>"); } if (b.body) return send(b.code, b.body); return fail(b.code, b.message ?? b.reason, b.reason); }
    if (p === "/token") return send(200, { access_token: "ok" });
    if (p.startsWith("/yt")) {
      const cost = req.method === "GET" ? 1 : 50; if (g.units + cost > 10000) return fail(403, "quota exceeded", "quotaExceeded"); g.units += cost;
      if (p === "/yt/channels") return send(200, { items: g.channel ? [g.channel] : [] });
      if (p === "/yt/commentThreads") return send(200, { items: g.comments.map((c) => ({ snippet: { topLevelComment: { snippet: { authorDisplayName: "@" + c.replace("UC", ""), authorChannelId: { value: c }, authorProfileImageUrl: "https://yt3.ggpht.com/x=s48-c-k" } } } })) });
      if (p === "/yt/subscriptions" && url.searchParams.get("channelId")) { const s = g.subs.find((x) => x.id === url.searchParams.get("channelId")); if (s && !s.isPublic) return fail(403, "private", "subscriptionForbidden"); return send(200, { items: s ? [{ snippet: { publishedAt: new Date(s.at).toISOString() } }] : [] }); }
      if (p === "/yt/subscriptions") {
        const all = g.subs.filter((s) => s.isPublic && !g.hidden.includes(s.id)).sort((a, b) => b.at - a.at).slice(0, 1000), from = Number(url.searchParams.get("pageToken") ?? 0);
        return send(200, { nextPageToken: from + 50 < all.length ? String(from + 50) : undefined, items: all.slice(from, from + 50).map((s) => ({ snippet: { publishedAt: new Date(s.at).toISOString() }, subscriberSnippet: { title: s.name, channelId: s.id, thumbnails: { high: { url: "pic:" + s.name } } } })) });
      }
      if (p === "/yt/videos" && req.method === "GET") return send(200, { items: [g.video] });
      if (p === "/yt/videos") { const { snippet } = json(); if (!snippet.categoryId || !snippet.title || snippet.title.length > 100) return fail(400, "bad title"); g.video.snippet = { ...snippet, channelId: "ME", channelTitle: "Lucas" }; return send(200, {}); }
      if (p === "/yt/thumbnails/set") { if (g.thumbs.length >= g.thumbLimit) return fail(429, "too many thumbnails recently", "uploadRateLimitExceeded"); g.thumbs.push(raw); return send(200, {}); }
    }
    if (g.driveDown) return fail(503, "Drive is having a day");
    if (p === "/sheets") return send(200, { spreadsheetId: "SHEET" });
    if (p === "/sheets/SHEET:batchUpdate") { for (const r of json().requests) { if (r.updateCells) g.line = []; if (r.appendCells) (r.appendCells.sheetId === 1 ? g.turns : g.line).push(...r.appendCells.rows.map((x) => x.values.map((v) => Object.values(v.userEnteredValue)[0]))); } return send(200, {}); }
    if (p.endsWith("/permissions")) { g.shared.push(p.split("/")[3]); return send(200, {}); }
    if (p === "/drive/files") return send(200, { id: "FOLDER" });
    if (p === "/dup/files") { g.pictures.push(raw); return send(200, { id: "PIC" + g.pictures.length }); }
    fail(404, "no such thing: " + p);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); const b = `http://127.0.0.1:${server.address().port}`;
  g.env = { TOKEN_URL: b + "/token", YOUTUBE_API: b + "/yt", YOUTUBE_UPLOAD: b + "/yt", SHEETS_API: b + "/sheets", DRIVE_API: b + "/drive", DRIVE_UPLOAD: b + "/dup", GOOGLE_CLIENT_ID: "x", GOOGLE_CLIENT_SECRET: "x", YOUTUBE_REFRESH_TOKEN: "x", SHEET_REFRESH_TOKEN: "x" };
  g.stop = () => { server.close(); server.closeAllConnections(); };
  return g;
}
