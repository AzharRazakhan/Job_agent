import "dotenv/config";
import fs from "node:fs";
import { chromium } from "playwright";
import { assistantSettings } from "./assistant-policy.js";
import { mailTransport } from "./mail.js";

try {
  console.log("Schedule:",assistantSettings());
  const profile=JSON.parse(fs.readFileSync("./profile.json","utf8"));
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is missing.");
  if (!fs.existsSync(profile.resumePath)) throw new Error("Resume file is missing.");
  if (process.env.AUTO_APPLY === "true") {
    if (process.env.REVIEW_MODE !== "false") throw new Error("AUTO_APPLY requires REVIEW_MODE=false for unattended forms.");
    if (!fs.existsSync(chromium.executablePath())) throw new Error("Install Chromium with npm run setup.");
  }
  if(process.env.EASY_APPLY_ENABLED === 'true' || process.env.EASY_APPLY_AUTO_SUBMIT === 'true') {
    if(!fs.existsSync('./data/linkedin-session-ready'))throw new Error('Easy Apply requires npm run linkedin:login first.');
    if(!fs.existsSync(chromium.executablePath()))throw new Error('Install Chromium with npm run setup.');
  }
  if (process.env.EMAIL_APPLY === "true" || process.env.EMAIL_NOTIFICATIONS === "true") mailTransport();
  if (process.env.EMAIL_NOTIFICATIONS === "true" && !process.env.NOTIFY_EMAIL) throw new Error("NOTIFY_EMAIL is missing.");
  console.log("Local configuration checks passed. SMTP credentials and live submission have not been verified.");
  console.log(`Auto forms: ${process.env.AUTO_APPLY === "true"}; recruiter email: ${process.env.EMAIL_APPLY === "true"}; notifications: ${process.env.EMAIL_NOTIFICATIONS === "true"}`);
  console.log(`Easy Apply discovery: ${process.env.EASY_APPLY_ENABLED === 'true'}; auto-submit with known answers: ${process.env.EASY_APPLY_AUTO_SUBMIT === 'true'}`);
  console.log("No network requests, email sends, or applications were performed.");
} catch (error) {console.error(error.message);process.exitCode=1;}
