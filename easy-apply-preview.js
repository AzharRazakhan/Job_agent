import 'dotenv/config';
import fs from 'node:fs';
import { searchEasyApplyJobs } from './easy-apply-jobs.js';
import { locationEligibility } from './job-policy.js';
try {
  const jobs=await searchEasyApplyJobs(JSON.parse(fs.readFileSync('profile.json','utf8')));
  for(const job of jobs) console.log(`${job.title} @ ${job.company} | ${job.location} | ${job.publishedAt}\n${job.url}\nLocation eligible: ${locationEligibility(job).eligible}`);
  console.log(`${jobs.length} Easy Apply listings. Preview only: no forms opened, no applications submitted, no mail sent.`);
}catch(error){console.error(error.message);process.exitCode=1;}
