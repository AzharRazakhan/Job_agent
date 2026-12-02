import "dotenv/config";
import fs from "fs";
import { discover } from "./discover.js";
import { scoreJob } from "./matcher.js";
import { applyGreenhouse } from "./apply.js";
import { seen, save, setStatus, failedApplication, storedJob, dailyAttempts, recordAttempt, reserveRecruiterEmail } from "./db.js";
import { backgroundAction, assistantSettings } from "./assistant-policy.js";
import { sendRecruiterApplication } from "./mail.js";
import { acquireLock } from "./run-lock.js";
import { readSettings, locationEligibility, matchesTargetRole } from "./job-policy.js";
import { isRecentJob } from "./job-freshness.js";
import { greenhouseTarget } from "./linkedin-jobs.js";
import { applyEasyApply } from './easy-apply-form.js';

const discoverOnly = process.argv.includes("--discover-only");
const background = process.argv.includes("--background");
if (!discoverOnly) {
  const release = acquireLock("./data/job-run.lock");
  process.on("exit", release);
}
if (!discoverOnly && !process.env.GEMINI_API_KEY?.trim()) {
  console.error("Set GEMINI_API_KEY in .env before running npm start.");
  process.exit(1);
}

const profile = JSON.parse(fs.readFileSync("./profile.json", "utf8"));
if (!discoverOnly && !fs.existsSync(profile.resumePath)) {
  console.error(`Resume not found: ${profile.resumePath}. Update resumePath in profile.json.`);
  process.exit(1);
}
const { minScore: MIN, maxApplications: MAX } = readSettings();
const { maxDaily, maxJobs } = assistantSettings();
const rescoreSkipped = process.argv.includes("--rescore-skipped");
const retryFailed = process.argv.includes("--retry-failed");

const discovered = await discover(profile);
const locationJobs = discovered.filter((j) => locationEligibility(j).eligible);
const roleJobs = locationJobs.filter((j) => matchesTargetRole(j,profile));
const recentJobs = roleJobs.filter((j) => isRecentJob(j));
const relevantJobs = [...new Map(recentJobs.map((j) => [j.id, j])).values()]
  .sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt));
console.log(`Location eligible (India + worldwide remote): ${locationJobs.length}/${discovered.length}. Target roles: ${roleJobs.length}. Published within 24h: ${relevantJobs.length}.`);
console.log(`Old/unknown/invalid publication dates excluded: ${roleJobs.length-recentJobs.length}. Publication age is never inferred from discovery/update time.`);
console.log(`Publication timestamps missing: ${roleJobs.filter(j=>!j.publishedAt).length}. LinkedIn search: ${process.env.LINKEDIN_SEARCH_ENABLED === "true"?"enabled":"disabled (set LINKEDIN_SEARCH_ENABLED=true after linkedin:login)"}.`);
if (discoverOnly) {
  for (const job of relevantJobs) console.log(`${job.title} @ ${job.company} | ${job.location} | Posted: ${job.publishedAt}\n  ${job.url}`);
  console.log("Discovery only: no Gemini requests or application forms opened.");
  process.exit(0);
}
const jobs = relevantJobs.filter((j) => {
  if (retryFailed) return failedApplication(j.id);
  const ready = ['ready','easy_apply_ready'].includes(storedJob(j.id)?.status);
  const canProcessReady = !background || backgroundAction(j, Boolean(greenhouseTarget(j))) !== "ready";
  return (ready && canProcessReady) || !seen(j.id, MIN, rescoreSkipped);
});
if (retryFailed) console.log("Retrying failed applications only; reviewed/submitted jobs remain excluded.");
console.log(`Minimum score: ${MIN}. Run limit: ${MAX}. Freshness limit: 24 hours.`);
if (rescoreSkipped) console.log("Rescoring skipped jobs using the current profile. Reviewed/submitted jobs remain excluded.");
console.log(`Found ${jobs.length} jobs to score`);
if (!jobs.length) console.log("No eligible fresh jobs. Check source coverage, publication dates, and LinkedIn setup. Rescoring cannot make old jobs newer.");

let applied = 0;
let attempted = 0;
let manual = 0;
let failed = 0;
let emailed = 0;
for (const job of background ? jobs.slice(0,maxJobs) : jobs) {
  if (attempted >= MAX) break;
  let result;
  try {
    const previous = storedJob(job.id);
    result = ['ready','easy_apply_ready'].includes(previous?.status) ? {score:previous.score,reason:previous.reason} : await scoreJob(profile, job);
  } catch (error) {
    const reason = String(error.message || error).split(process.env.GEMINI_API_KEY).join("[REDACTED]");
    save({ id: job.id, source: job.source, company: job.company, title: job.title, url: job.url,
      score: null, reason, status: "scoring_error" });
    console.error(`Scoring failed for ${job.title} @ ${job.company}: ${reason}`);
    console.error("Stopping this run. Unscored jobs will be retried on the next npm start.");
    process.exitCode = 1;
    break;
  }
  const { score, reason } = result;
  const base = { id: job.id, source: job.source, company: job.company, title: job.title, url: job.url, score, reason,
    publishedAt:job.publishedAt, workMode:locationEligibility(job).mode,applicationMethod:job.applicationMethod };
  console.log(`[${score}] ${job.title} @ ${job.company} - ${reason}`);

  if (score < MIN) { save({ ...base, status: "skipped" }); continue; }
  if (!isRecentJob(job)) { save({...base,status:"expired"}); console.log("  Job aged past 24 hours during scoring; no application attempted."); continue; }
  const target = greenhouseTarget(job);
  const action = backgroundAction(job, Boolean(target));
  if (background && action === "ready") {
    save({ ...base, status: job.applicationMethod==='easy_apply'?'easy_apply_ready':'ready' });
    console.log(`  Queued for review: ${job.applicationUrl || job.url}`);
    continue;
  }
  if (dailyAttempts() >= maxDaily) {
    save({ ...base, status: "ready" });
    console.log(`Daily attempt limit (${maxDaily}) reached. Remaining jobs will wait.`);
    break;
  }
  save({ ...base, status: "matched" });
  attempted++;
  recordAttempt(job.id);

  if(job.applicationMethod==='easy_apply') {
    const res=await applyEasyApply(profile,job,{autoSubmit:action==='easy_apply'}).catch(error=>({ok:false,status:'error',error:error.message}));
    setStatus(job.id,res.status,res.error || null);
    if(res.ok)applied++;
    else{failed++;console.error(`Easy Apply needs attention: ${res.error || res.status}`);}
    if(res.status==='application_limit')break;
  } else if (action === "email") {
    if (!reserveRecruiterEmail(job.applicationEmail,job.id)) {
      setStatus(job.id,"duplicate_email");
      console.log("  Skipped email: this recruiter address already had an application attempt today.");
      continue;
    }
    // Persist uncertainty before sending: a crash must not automatically resend.
    setStatus(job.id,"email_sending");
    try {
      const res = await sendRecruiterApplication(profile,job);
      setStatus(job.id,res.status);
      emailed++;
    } catch (error) {
      setStatus(job.id,"email_unconfirmed",error.message);
      failed++;
      console.error(`Email needs checking before retry: ${error.message}`);
    }
  } else if (target) {
    const res = await applyGreenhouse(profile, target).catch((error) => ({ ok: false, status: "error", error: error.message }));
    setStatus(job.id, res.status, res.error || (res.unknown?.join(" | ")) || null);
    if (res.ok) applied++;
    else {
      failed++;
      console.error(`Application needs attention: ${res.error || res.status}`);
    }
  } else {
    console.log(`  Manual application (${job.source}): ${job.applicationUrl || job.url}`);
    if (job.source === "linkedin") console.log("  Follow the listing/post's application instructions. No application has been submitted.");
    setStatus(job.id, "manual");
    manual++;
  }
  await new Promise((r) => setTimeout(r, 5000 + Math.random() * 5000)); // human-like pacing
}
console.log(`Done. Attempted: ${attempted}. Submitted/reviewed: ${applied}. Application emails accepted by SMTP: ${emailed}. Manual links: ${manual}. Failed/needs attention: ${failed}.`);
