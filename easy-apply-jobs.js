import "dotenv/config";
import fs from "node:fs";
import { chromium } from "playwright";
import { acquireLock } from "./run-lock.js";
import { publicationFromLabel } from "./linkedin-post-parser.js";
import { normalizeLinkedInJob } from "./linkedin-jobs.js";
import { matchesTargetRole } from "./job-policy.js";
import { isRecentJob } from "./job-freshness.js";

export const easyJobCardSelector='[componentkey^="job-card-component-ref-"], [data-job-id], [data-occludable-job-id]';
export function extractEasyJobCard(el) {
  const id=el.getAttribute('data-job-id') || el.getAttribute('data-occludable-job-id') || el.getAttribute('componentkey')?.match(/job-card-component-ref-(\d+)/)?.[1];
  const lines=(el.innerText || '').split('\n').map(s=>s.trim()).filter(Boolean).filter((s,i,a)=>i===0||s!==a[i-1]);
  return {id,title:lines[0],company:lines[1],location:lines[2],
    ageLabel:lines.find(s=>/^Posted\s+\d+\s*(?:minutes?|mins?|m|hours?|hrs?|h)\b/i.test(s)) || '',
    easyApply:/\bEasy Apply\b/i.test(el.innerText || '')};
}

export async function searchEasyApplyJobs(profile) {
  if(!fs.existsSync('./data/linkedin-session-ready')) throw new Error('Run npm run linkedin:login first.');
  const release=acquireLock('./data/linkedin-browser.lock');
  let context;
  try {
    context=await chromium.launchPersistentContext('./data/linkedin-browser',{headless:true});
    const page=context.pages()[0] || await context.newPage();
    const detail=await context.newPage();
    const maxQueries=Number(process.env.EASY_APPLY_MAX_SEARCHES || 3);
    const perQuery=Number(process.env.EASY_APPLY_JOBS_PER_SEARCH || 5);
    if(!Number.isInteger(maxQueries)||maxQueries<1||maxQueries>10||!Number.isInteger(perQuery)||perQuery<1||perQuery>25) throw new Error('Easy Apply limits: 1–10 searches and 1–25 jobs per search.');
    const queries=(process.env.EASY_APPLY_QUERIES?.split('|') || profile.targetRoles).map(s=>s.trim()).filter(Boolean).slice(0,maxQueries);
    const jobs=new Map();
    for(const query of queries) {
      const url=new URL('https://www.linkedin.com/jobs/search/');
      for(const [key,value] of Object.entries({keywords:query,location:'India',f_AL:'true',f_TPR:'r86400'})) url.searchParams.set(key,value);
      await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
      if(/login|checkpoint|challenge|authwall/.test(page.url())) throw new Error('LinkedIn login/verification required; run linkedin:login.');
      const cards=page.locator(easyJobCardSelector);
      try {await cards.first().waitFor({state:'attached',timeout:15000});}
      catch {console.warn(`[easy-apply] No recognizable cards for '${query}'.`);continue;}
      const observed=Date.now();
      const unique=new Map();
      for(let i=0;i<Math.min(await cards.count(),60);i++) {
        const card=await cards.nth(i).evaluate(extractEasyJobCard);
        if(card.id) unique.set(card.id,card);
      }
      let accepted=0;
      for(const card of [...unique.values()].filter(j=>j.easyApply && matchesTargetRole(j,profile)).slice(0,perQuery)) {
        if(jobs.has(`li-${card.id}`)) continue;
        const publishedAt=publicationFromLabel(card.ageLabel,observed);
        if(!isRecentJob({publishedAt})) continue;
        const jobUrl=`https://www.linkedin.com/jobs/view/${card.id}/`;
        await detail.goto(jobUrl,{waitUntil:'domcontentloaded',timeout:30000});
        try {await detail.getByRole('heading',{name:'About the job',exact:true}).waitFor({timeout:10000});}
        catch {continue;}
        if(!await detail.getByRole('button',{name:/^Easy Apply(?: to .*)?$|^Continue (?:applying|application)(?: to .*)?$/i}).count()) continue;
        const description=await detail.evaluate(()=>{
          const text=document.body.innerText;
          const start=text.indexOf('About the job');
          if(start<0)return '';
          const rest=text.slice(start+13);
          return rest.split(/Set alert for similar jobs|About the company|More jobs/)[0].trim();
        });
        if(!description)continue;
        const job=normalizeLinkedInJob({url:jobUrl,title:card.title,company:card.company,location:card.location,description,publishedAt,applicationMethod:'easy_apply'});
        job.publicationSource='linkedin.job_posted_age_conservative';
        jobs.set(job.id,job);accepted++;
      }
      console.log(`[easy-apply] '${query}': ${unique.size} cards, ${accepted} fresh listings with full descriptions.`);
    }
    const result=[...jobs.values()];
    fs.writeFileSync('./data/easy-apply-results.json',JSON.stringify(result,null,2));
    return result;
  }finally{await context?.close();release();}
}
