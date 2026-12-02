import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { extractEasyJobCard } from './easy-apply-jobs.js';
import { knownApplicationAnswer, fillEasyApplyStep } from './easy-apply-fields.js';
import { backgroundAction } from './assistant-policy.js';
import { applyEasyApply } from './easy-apply-form.js';

test('Easy Apply routing is independent of employer form and email settings',()=>{
  const job={applicationMethod:'easy_apply'};
  assert.equal(backgroundAction(job,false,{EASY_APPLY_AUTO_SUBMIT:'true'}),'easy_apply');
  assert.equal(backgroundAction(job,false,{EMAIL_APPLY:'true',AUTO_APPLY:'true',REVIEW_MODE:'false'}),'ready');
});
test('skill experience and sponsorship are never inferred from total experience',()=>{
  const p={facts:{yearsOfExperience:4}};
  assert.equal(knownApplicationAnswer('Total years of experience',p),'4');
  assert.equal(knownApplicationAnswer('How many years of Angular experience?',p),null);
  assert.equal(knownApplicationAnswer('Do you require sponsorship?',p),null);
  assert.equal(knownApplicationAnswer('Phone country code*',{phone:'+919876543210'}),'+91');
  assert.equal(knownApplicationAnswer('Mobile phone number*',{phone:'+919876543210'}),'9876543210');
  assert.equal(knownApplicationAnswer('How many years of Angular experience?',{...p,applicationAnswers:{'How many years of Angular experience?':'3'}}),'3');
});
test('expired or unverified jobs are rejected before opening a browser',async()=>{
  assert.equal((await applyEasyApply({}, {url:'https://example.com'})).status,'needs_review');
  assert.equal((await applyEasyApply({}, {applicationMethod:'easy_apply',url:'https://www.linkedin.com/jobs/view/123/',publishedAt:'2020-01-01T00:00:00Z'})).status,'expired');
});
test('extracts observed job cards and blocks unknown required saved answers',async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage();
    await page.setContent(`<div id="card" componentkey="job-card-component-ref-123"><p>Full Stack Developer<br>Full Stack Developer</p><p>Example</p><p>Pune (Hybrid)</p><p>Posted 3 hours ago</p><p>Easy Apply</p></div>`);
    const card=await page.locator('#card').evaluate(extractEasyJobCard);
    assert.deepEqual(card,{id:'123',title:'Full Stack Developer',company:'Example',location:'Pune (Hybrid)',ageLabel:'Posted 3 hours ago',easyApply:true});
    await page.setContent(`<div role="dialog"><label for="email">Email address*</label><input id="email" type="email" required value="old@example.com"><label for="visa">Do you require sponsorship?*</label><select id="visa" required><option value="yes" selected>Yes</option><option value="no">No</option></select></div>`);
    const dialog=page.getByRole('dialog');
    const missing=await fillEasyApplyStep(dialog,{email:'test@example.com'});
    assert.equal(await page.locator('#email').inputValue(),'test@example.com');
    assert.ok(missing.some(label=>label.includes('sponsorship')));
    assert.deepEqual(await fillEasyApplyStep(dialog,{email:'test@example.com',applicationAnswers:{'Do you require sponsorship?*':'No'}}),[]);
    assert.equal(await page.locator('#visa').inputValue(),'no');
  }finally{await browser.close();}
});
