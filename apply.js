import { chromium } from "playwright";
import { answerQuestion } from "./matcher.js";
import { existsSync } from "node:fs";
import { firstNameSelector, fillBasicFields, missingRequiredFields } from "./application-fields.js";
import { isRecentJob } from "./job-freshness.js";

const REVIEW = process.env.REVIEW_MODE !== "false";

// Persistent profile = your own logged-in session, no CAPTCHA bypassing.
export async function applyGreenhouse(profile, job) {
  if (!isRecentJob(job)) return {ok:false,status:"expired",error:"Original publication is unknown or outside the last 24 hours."};
  if (!existsSync(profile.resumePath)) {
    return { ok: false, status: "error", error: `Resume not found: ${profile.resumePath}` };
  }
  let ctx;
  try {
    ctx = await chromium.launchPersistentContext("./data/browser", { headless: !REVIEW });
    const page = ctx.pages()[0] || (await ctx.newPage());
    // Employer pages may embed the form in an iframe. Use the hosted form directly.
    const jobId = job.id?.replace(/^gh-/, "");
    const formUrl = /^\d+$/.test(jobId || "")
      ? `https://job-boards.greenhouse.io/${encodeURIComponent(job.company)}/jobs/${jobId}`
      : job.url;
    await page.goto(formUrl, { waitUntil: "domcontentloaded" });
    await page.locator(firstNameSelector).filter({ visible: true }).first().waitFor({ timeout: 30000 });
    await fillBasicFields(page, profile);

    // Custom questions: answer from profile facts only, otherwise flag.
    const unknown = [];
    const fields = await page.locator("#custom_fields .field, .application-question, .js-form-item").all();
    for (const f of fields) {
      const label = (await f.locator("label").first().innerText().catch(() => "")).trim();
      const input = f.locator('input[type=text]:visible, textarea:visible').first();
      if (!label || !(await input.count())) continue;
      if (await input.inputValue()) continue;
      const ans = /linkedin/i.test(label) ? profile.linkedin
        : /^(website|github)/i.test(label) ? profile.github
        : await answerQuestion(profile, label);
      if (ans) await input.fill(ans);
      else unknown.push(label);
    }

    unknown.push(...await missingRequiredFields(page));
    if (unknown.length) {
      console.log(`  ⚠ Needs your input: ${unknown.join(" | ")}`);
      if (!REVIEW) return { ok: false, status: "needs_review", unknown };
    }

    if (REVIEW) {
      console.log("  👀 Review the form in the browser, submit it manually, then press Enter here.");
      await new Promise((r) => process.stdin.once("data", r));
      return { ok: true, status: "reviewed_by_user" };
    }
    if (!isRecentJob(job)) return {ok:false,status:"expired",error:"Job aged past 24 hours while preparing the application."};
    await page.locator('#submit_app, #edit-submit-button, button[type="submit"]').filter({ visible: true }).last().click();
    try {
      await page.getByText(/thank you for applying|application (has been |was )?(successfully )?(submitted|received)|thanks for applying/i).first().waitFor({ timeout: 20000 });
    } catch {
      return { ok: false, status: "submission_unconfirmed", error: "Submit was attempted but no confirmation appeared. Check the application before retrying." };
    }
    return { ok: true, status: "submitted" };
  } catch (e) {
    return { ok: false, status: "error", error: e.message };
  } finally {
    await ctx?.close();
  }
}
