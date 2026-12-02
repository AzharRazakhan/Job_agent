import "dotenv/config";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { assistantSettings } from "./assistant-policy.js";
import { acquireLock } from "./run-lock.js";
import { sendDigest, mailTransport } from "./mail.js";
import { pendingNotifications, markNotified } from "./db.js";

const { interval } = assistantSettings();
if (!process.env.GEMINI_API_KEY) throw new Error("Configure GEMINI_API_KEY in .env first.");
if (process.env.EMAIL_APPLY === "true" || process.env.EMAIL_NOTIFICATIONS === "true") mailTransport();
if (process.env.EMAIL_NOTIFICATIONS === "true" && !process.env.NOTIFY_EMAIL) throw new Error("Configure NOTIFY_EMAIL first.");
if (process.env.AUTO_APPLY === "true" && process.env.REVIEW_MODE !== "false") throw new Error("AUTO_APPLY requires REVIEW_MODE=false.");
const release = acquireLock("./data/assistant.lock");
process.on("exit",release);
let child;
let stopping = false;
const controller = new AbortController();
const stop = ()=>{
  stopping=true; controller.abort(); child?.kill();
};
for (const signal of ["SIGINT","SIGTERM"]) process.on(signal,stop);
const stopWatcher = setInterval(()=>{
  if (fs.existsSync("./data/assistant-stop")) stop();
},1000);
stopWatcher.unref();
console.log(`Assistant running. Checks every ${interval} minutes. Ctrl+C stops it.`);
console.log("Sources: public employer boards and imported LinkedIn jobs/posts. India + worldwide remote; original publication within 24h required.");
console.log(`Auto forms: ${process.env.AUTO_APPLY === "true" && process.env.REVIEW_MODE === "false"}; recruiter email: ${process.env.EMAIL_APPLY === "true"}; notifications: ${process.env.EMAIL_NOTIFICATIONS === "true"}`);
console.log(`Easy Apply discovery: ${process.env.EASY_APPLY_ENABLED === 'true'}; auto-submit with known answers: ${process.env.EASY_APPLY_AUTO_SUBMIT === 'true'}`);
while (!stopping) {
  let exitCode;
  try {
    exitCode = await new Promise((resolve,reject)=>{
      child=spawn(process.execPath,["index.js","--background"],{cwd:process.cwd(),env:process.env,stdio:"inherit",windowsHide:true});
      child.once("error",reject);
      child.once("exit",resolve);
    });
    child=undefined;
    if (!stopping) {
      const pending = pendingNotifications();
      if (await sendDigest(pending)) markNotified(pending);
    }
  } catch (error) {
    console.error(`Assistant cycle failed: ${error.message}`);
  }
  const status={pid:process.pid,lastCycle:new Date().toISOString(),exitCode:exitCode ?? null,
    nextCheck:stopping?null:new Date(Date.now()+interval*60000).toISOString()};
  fs.writeFileSync("./data/assistant-status.json",JSON.stringify(status,null,2));
  if (process.argv.includes("--once") || stopping) break;
  console.log(`Next check in ${interval} minutes.`);
  try { await sleep(interval*60000,undefined,{signal:controller.signal}); } catch {}
}
clearInterval(stopWatcher);
