import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { assistantSettings, backgroundAction } from "./assistant-policy.js";
import { recruiterMessage } from "./mail.js";
import { normalizeLinkedInJob } from "./linkedin-jobs.js";
import { shouldReconsider } from "./job-policy.js";

test("unattended actions need explicit configuration and never wait for review",()=>{
  assert.equal(backgroundAction({},true,{}),"ready");
  assert.equal(backgroundAction({},true,{AUTO_APPLY:"true",REVIEW_MODE:"true"}),"ready");
  assert.equal(backgroundAction({},true,{AUTO_APPLY:"true",REVIEW_MODE:"false"}),"form");
  assert.equal(backgroundAction({applicationEmail:"jobs@example.com"},false,{EMAIL_APPLY:"true"}),"email");
  assert.equal(backgroundAction({},false,{EMAIL_APPLY:"true"}),"ready");
  assert.throws(()=>assistantSettings({CHECK_INTERVAL_MINUTES:"0"}));
  assert.throws(()=>assistantSettings({MAX_JOBS_PER_CYCLE:"NaN"}));
});
test("recruiter email uses supplied facts and attaches a resume without sending",async()=>{
  const message=recruiterMessage({firstName:"Test",lastName:"Candidate",summary:"Angular developer",email:"candidate@example.com",resumePath:"package.json"},
    {title:"Developer",company:"Example",url:"https://example.com/job",applicationEmail:"jobs@example.com"},"candidate@example.com");
  const result=await nodemailer.createTransport({jsonTransport:true}).sendMail(message);
  const output=JSON.parse(result.message);
  assert.equal(output.to[0].address,"jobs@example.com");
  assert.equal(output.attachments[0].filename,"Resume.pdf");
  assert.match(output.text,/Angular developer/);
});
test("rejects extra email recipients imported from posts",()=>{
  assert.throws(()=>normalizeLinkedInJob({url:"https://www.linkedin.com/jobs/view/123",title:"Developer",company:"Example",location:"India",description:"Job",applicationEmail:"a@example.com,b@example.com"}));
});

test("uncertain and sent emails are not automatically sent again",()=>{
  for (const status of ["email_sent","email_sending","email_unconfirmed","submission_unconfirmed"]) {
    assert.equal(shouldReconsider({status,score:90},60,true),false);
  }
});
