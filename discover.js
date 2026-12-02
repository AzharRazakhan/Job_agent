// Uses the public job-board APIs of Greenhouse and Lever (no scraping, no login).
import fs from "node:fs";
import { normalizeLinkedInJob } from "./linkedin-jobs.js";
const strip = (html = "") => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

async function greenhouse(token) {
  const r = await fetch(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}; check the company board token`);
  const { jobs } = await r.json();
  return jobs.map((j) => ({
    id: `gh-${j.id}`, source: "greenhouse", company: token, title: j.title,
    location: j.location?.name || "", url: j.absolute_url,
    publishedAt: j.first_published || null,
    publicationSource: j.first_published ? "greenhouse.first_published" : null,
    description: strip(j.content).slice(0, 6000),
  }));
}

async function lever(company) {
  const r = await fetch(`https://api.lever.co/v0/postings/${company}?mode=json`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}; check the company board token`);
  const jobs = await r.json();
  return jobs.map((j) => ({
    id: `lv-${j.id}`, source: "lever", company, title: j.text,
    location: j.categories?.location || "", url: j.hostedUrl,
    // Creation/updated timestamps are not proof of original publication.
    publishedAt: null,
    description: (j.descriptionPlain || "").slice(0, 6000),
  }));
}

export async function discover(profile) {
  const out = [];
  if(process.env.EASY_APPLY_ENABLED === 'true') {
    try {
      const { searchEasyApplyJobs }=await import('./easy-apply-jobs.js');
      const jobs=await searchEasyApplyJobs(profile);
      out.push(...jobs);
      console.log(`[easy-apply] ${jobs.length} listings discovered; no recruiter email required.`);
    }catch(error){console.warn(`[easy-apply] ${error.message}`);}
  }
  if (process.env.LINKEDIN_SEARCH_ENABLED === "true") {
    try {
      const { searchLinkedInPosts } = await import("./linkedin-browser.js");
      const jobs = await searchLinkedInPosts(profile);
      out.push(...jobs);
      console.log(`[linkedin/search] ${jobs.length} dated hiring posts with application emails`);
    } catch(error) {console.warn(`[linkedin/search] ${error.message}`);}
  }
  if (fs.existsSync("./data/linkedin-jobs.json")) {
    const imported = JSON.parse(fs.readFileSync("./data/linkedin-jobs.json", "utf8")).map(normalizeLinkedInJob);
    out.push(...imported);
    console.log(`[linkedin/imported] ${imported.length} listings/posts`);
  }
  for (const [source, load] of [["greenhouse", greenhouse], ["lever", lever]]) {
    for (const token of profile.companies?.[source] || []) {
      try {
        const jobs = await load(token);
        console.log(`[${source}/${token}] ${jobs.length} listings`);
        out.push(...jobs);
      } catch (error) {
        console.warn(`[${source}/${token}] Discovery failed: ${error.message}`);
      }
    }
  }
  return out;
}
