import 'dotenv/config';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { createInterface } from 'node:readline/promises';
import { acquireLock } from './run-lock.js';
import { fillEasyApplyStep } from './easy-apply-fields.js';
import { isRecentJob } from './job-freshness.js';

export async function applyEasyApply(profile,job,{autoSubmit=false}={}) {
  if(job.applicationMethod!=='easy_apply' || !/^https:\/\/www\.linkedin\.com\/jobs\/view\/\d+\/?$/.test(job.url)) return {ok:false,status:'needs_review',error:'Not a verified Easy Apply job URL.'};
  if(!isRecentJob(job))return {ok:false,status:'expired',error:'Publication outside the last 24 hours.'};
  if(!fs.existsSync(profile.resumePath))return {ok:false,status:'error',error:'Resume file missing.'};
  const release=acquireLock('./data/linkedin-browser.lock');
  let context,prompt,submitAttempted=false;
  try {
    context=await chromium.launchPersistentContext('./data/linkedin-browser',{headless:autoSubmit});
    const page=context.pages()[0] || await context.newPage();
    await page.goto(job.url,{waitUntil:'domcontentloaded',timeout:30000});
    if(/login|checkpoint|challenge|authwall/.test(page.url())) return {ok:false,status:'needs_review',error:'LinkedIn requires login or verification.'};
    if(await page.getByRole('button',{name:/^Applied$/i}).count())return {ok:false,status:'already_applied',error:'LinkedIn indicates this job was already applied to.'};
    const apply=page.getByRole('button',{name:/^Easy Apply(?: to .*)?$|^Continue (?:applying|application)(?: to .*)?$/i}).first();
    await apply.waitFor({timeout:15000});
    await apply.click();
    const dialog=page.getByRole('dialog').last();
    await dialog.waitFor({state:'visible',timeout:10000});
    for(let step=0;step<8;step++) {
      if(await page.getByText(/(?:reached|exceeded).*(?:daily|application) limit|daily.*easy apply.*limit/i).first().isVisible().catch(()=>false))return {ok:false,status:'application_limit',error:'LinkedIn application limit reached. No further submission attempted.'};
      const upload=dialog.locator('input[type="file"]');
      if(await upload.count())await upload.first().setInputFiles(profile.resumePath);
      const missing=await fillEasyApplyStep(dialog,profile);
      if(missing.length) {
        if(autoSubmit)return {ok:false,status:'needs_review',error:`Required answers missing: ${missing.join(' | ')}`};
        console.log(`Complete required answers in the browser: ${missing.join(' | ')}`);
      }
      const submit=dialog.getByRole('button',{name:/^submit application$/i});
      if(!autoSubmit && (missing.length || await submit.count())) {
        console.log('Review and submit this Easy Apply application yourself, then press Enter. Enter alone does not mark it submitted.');
        prompt=createInterface({input:process.stdin,output:process.stdout});
        await prompt.question('Press Enter after completing review: ');
        const confirmed=await page.getByText(/your application was sent|application (?:was |has been )?submitted/i).first().isVisible().catch(()=>false);
        return confirmed?{ok:true,status:'submitted'}:{ok:false,status:'needs_review',error:'No submission confirmation observed. Check LinkedIn before retrying.'};
      }
      if(await submit.count()) {
        if(!isRecentJob(job))return {ok:false,status:'expired',error:'Job became older than 24 hours during preparation.'};
        const follow=dialog.getByRole('checkbox',{name:/^follow\b/i});
        for(let i=0;i<await follow.count();i++)if(await follow.nth(i).isChecked())await follow.nth(i).uncheck();
        submitAttempted=true;
        await submit.click();
        try {
          await page.getByText(/your application was sent|application (?:was |has been )?submitted/i).first().waitFor({timeout:15000});
          return {ok:true,status:'submitted'};
        }catch{return {ok:false,status:'submission_unconfirmed',error:'Submission attempted, but no confirmation. Verify on LinkedIn before retrying.'};}
      }
      const next=dialog.getByRole('button',{name:/^(?:next|review|continue)(?: application)?$/i}).first();
      if(!await next.count())return {ok:false,status:'needs_review',error:'Unsupported application step.'};
      await next.click();
      await page.waitForTimeout(500);
    }
    return {ok:false,status:'needs_review',error:'Application exceeded the supported step limit.'};
  }catch(error){return {ok:false,status:submitAttempted?'submission_unconfirmed':'error',error:error.message};}
  finally{prompt?.close();await context?.close();release();}
}
