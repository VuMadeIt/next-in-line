import http from "node:http"; import { chromium } from "playwright-core";
const id="IdlmVtiagto";
const srv=http.createServer((q,r)=>{r.writeHead(200,{"content-type":"text/html","referrer-policy":"strict-origin-when-cross-origin"});r.end(`<body style="margin:0;background:#fff"><iframe width="1280" height="720" style="border:0;display:block" referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube.com/embed/${id}"></iframe>`)}).listen(8123);
const b=await chromium.launch({channel:"chrome"}); const p=await b.newPage({viewport:{width:1280,height:720}});
const seen=new Set(); p.on("response",r=>{const u=r.url(); if(/ytimg|googleusercontent/.test(u)) seen.add(r.status()+" "+u.slice(0,120))});
await p.goto("http://localhost:8123/"); await p.waitForTimeout(8000);
await p.screenshot({path:"probe.jpg",type:"jpeg",quality:90});
const f=p.frames().find(f=>f.url().includes("youtube")); console.log("frame",f?.url()); console.log((await f?.evaluate(()=>document.body.innerText).catch(e=>e.message))?.slice(0,500)); console.log([...seen].join("\n"));
await b.close(); srv.close();
