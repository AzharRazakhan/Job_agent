import "dotenv/config";
import fs from "node:fs";
import { searchLinkedInPosts } from "./linkedin-browser.js";
import { isRecentJob } from "./job-freshness.js";
import { locationEligibility } from "./job-policy.js";
try {
  const profile=JSON.parse(fs.readFileSync("profile.json","utf8"));
  const jobs=await searchLinkedInPosts(profile);
  for (const job of jobs) console.log(`${job.title} | ${job.location} | ${job.applicationEmail} | ${job.publishedAt}\n${job.url}\nEligible: ${isRecentJob(job)&&locationEligibility(job).eligible}`);
  console.log(`Found ${jobs.length} dated hiring posts with one explicit application email. No emails sent and no applications submitted.`);
} catch(error) {console.error(error.message);process.exitCode=1;}
