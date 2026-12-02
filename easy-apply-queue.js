import 'dotenv/config';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import { applyEasyApply } from './easy-apply-form.js';
import { storedJob, dailyAttempts, recordAttempt, setStatus } from './db.js';
import { assistantSettings } from './assistant-policy.js';
import { acquireLock } from './run-lock.js';
const idIndex=process.argv.indexOf('--id');
if(idIndex<0) {
  const db=new Database('./data/jobs.db',{readonly:true});
  const jobs=db.prepare("SELECT id,title,company,score,status,url,application_error FROM jobs WHERE application_method='easy_apply' ORDER BY updated_at DESC").all();
  for(const job of jobs)console.log(JSON.stringify(job));
  db.close();
} else {
  const release=acquireLock('./data/job-run.lock');
  try {
    const job=storedJob(process.argv[idIndex+1]);
    if(!job || job.application_method!=='easy_apply')throw new Error('Choose an Easy Apply ID from the queue.');
    if(!['easy_apply_ready','ready','needs_review','error'].includes(job.status))throw new Error('This job cannot be retried automatically; check its current application status.');
    if(dailyAttempts()>=assistantSettings().maxDaily)throw new Error('Daily attempt limit reached.');
    recordAttempt(job.id);
    const result=await applyEasyApply(JSON.parse(fs.readFileSync('profile.json','utf8')),{...job,applicationMethod:'easy_apply',publishedAt:job.published_at},{autoSubmit:process.argv.includes('--auto')});
    setStatus(job.id,result.status,result.error || null);
    console.log(result);
  }catch(error){console.error(error.message);process.exitCode=1;}finally{release();}
}
