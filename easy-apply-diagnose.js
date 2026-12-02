import "dotenv/config";
import fs from "node:fs";
import { chromium } from "playwright";
import { acquireLock } from "./run-lock.js";
const release=acquireLock("./data/linkedin-browser.lock");
let context;
try {
  context=await chromium.launchPersistentContext("./data/linkedin-browser",{headless:true});
  const page=context.pages()[0] || await context.newPage();
  const url=new URL("https://www.linkedin.com/jobs/search/");
  for(const [key,value] of Object.entries({keywords:"Full Stack Developer",location:"India",f_AL:"true",f_TPR:"r86400"}))url.searchParams.set(key,value);
  await page.goto(process.argv.includes('--job')?'https://www.linkedin.com/jobs/view/4493667016/':url.href,{waitUntil:"domcontentloaded",timeout:30000});
  await page.waitForTimeout(6000);
  if(process.argv.includes('--dialog')) {
    await page.getByRole('button',{name:/^Easy Apply(?: to .*)?$/i}).first().click();
    await page.getByRole('dialog').last().waitFor({state:'visible',timeout:10000});
    const dialog=page.getByRole('dialog').last();
    console.log('Dialog fields:',await dialog.locator('input,select,textarea').evaluateAll(els=>els.map(e=>({type:e.type,label:e.labels?.[0]?.textContent?.trim()||e.getAttribute('aria-label'),required:e.required}))));
    console.log('Dialog buttons:',await dialog.getByRole('button').allTextContents());
  }
  const report=await page.evaluate(()=>({url:location.href,title:document.title,text:document.body.innerText.slice(0,12000),
    links:[...document.querySelectorAll('a[href*="/jobs/view/"]')].slice(0,5).map(a=>{
      const chain=[];let p=a;for(let i=0;p&&i<5;i++,p=p.parentElement)chain.push({tag:p.tagName,attrs:[...p.attributes].map(x=>[x.name,x.value]),text:p.innerText?.slice(0,500)});return chain;
    }),
    buttons:[...document.querySelectorAll('button')].filter(b=>/easy apply/i.test(b.innerText||b.getAttribute('aria-label')||'')).map(b=>({text:b.innerText,label:b.getAttribute('aria-label')})),
    structures:[...document.querySelectorAll('h1,h2,h3,h4,p,span')].filter(e=>e.textContent?.trim()==='Full Stack Developer').slice(0,2).map(e=>{
      const chain=[];let p=e;for(let i=0;p&&i<7;i++,p=p.parentElement)chain.push({tag:p.tagName,attrs:[...p.attributes].map(a=>[a.name,a.value]),text:p.innerText?.slice(0,600)});return chain;
    }),
    jobAttributes:[...document.querySelectorAll('*')].flatMap(e=>[...e.attributes].filter(a=>/job-card|jobPosting|4493667016/i.test(a.value)).map(a=>({tag:e.tagName,name:a.name,value:a.value.slice(0,180)}))).slice(0,25),
    headings:[...document.querySelectorAll('h1,h2,h3,[role="heading"]')].map(h=>({text:h.textContent,tag:h.tagName,parentAttrs:[...h.parentElement.attributes].map(a=>[a.name,a.value])})).slice(0,20),
    controls:[...document.querySelectorAll('button,[role="button"]')].filter(b=>/apply|resume|next|review/i.test(b.innerText||b.getAttribute('aria-label')||'')).map(b=>({text:b.innerText,label:b.getAttribute('aria-label'),tag:b.tagName})).slice(0,20),
  }));
  fs.writeFileSync('./data/easy-apply-diagnostic.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}finally{await context?.close();release();}
