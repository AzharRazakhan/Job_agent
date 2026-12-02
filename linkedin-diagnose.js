import "dotenv/config";
import fs from "node:fs";
import { chromium } from "playwright";
import { acquireLock } from "./run-lock.js";
const release=acquireLock("./data/linkedin-browser.lock");
let context;
try {
  context=await chromium.launchPersistentContext("./data/linkedin-browser",{headless:true});
  const page=context.pages()[0] || await context.newPage();
  const url=new URL("https://www.linkedin.com/search/results/content/");
  url.searchParams.set("keywords","hiring full stack");
  url.searchParams.set("datePosted",JSON.stringify(["past-24h"]));
  await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:30000});
  await page.waitForTimeout(8000);
  if (process.argv.includes("--copy-link")) {
    await context.grantPermissions(["clipboard-read","clipboard-write"],{origin:"https://www.linkedin.com"});
    const first=page.locator('[role="listitem"][componentkey^="update-card-focus"]').first();
    await first.getByRole('button',{name:/open control menu for post/i}).click();
    console.log('Menu labels:',await page.locator('[role="menu"], [role="menuitem"]').allTextContents());
    const copy=page.getByText(/copy link to post/i).first();
    await copy.waitFor({state:"visible",timeout:5000});
    console.log('Copy link control count:',await copy.count());
    if(await copy.count()) {
      await copy.click();
      await page.waitForTimeout(300);
      console.log('Copied post URL:',await page.evaluate(()=>navigator.clipboard.readText()));
    }
  }
  const report=await page.evaluate(()=>({
    url:location.href,title:document.title,
    loginInputs:document.querySelectorAll('input[type="password"]').length,
    urnCards:document.querySelectorAll('[data-urn^="urn:li:activity:"], [data-urn^="urn:li:ugcPost:"]').length,
    postLinks:[...document.querySelectorAll('a[href*="/feed/update/"], a[href*="/posts/"]')].slice(0,5).map(a=>({href:a.getAttribute('href'),text:a.textContent?.slice(0,100),parentTag:a.parentElement?.tagName,parentClass:a.parentElement?.className})),
    dataViews:[...new Set([...document.querySelectorAll('[data-view-name]')].map(e=>e.getAttribute('data-view-name')))].slice(0,40),
    articles:document.querySelectorAll('article, [role="article"]').length,
    structure:[...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')].filter(e=>e.textContent?.trim()==='Feed post').slice(0,2).map(e=>{
      const chain=[];let p=e;for(let i=0;p&&i<6;i++,p=p.parentElement) chain.push({tag:p.tagName,attrs:[...p.attributes].map(a=>[a.name,a.value]),textLength:p.textContent?.length,html:p.outerHTML.slice(0,400)});return chain;
    }),
    urnAttributes:[...document.querySelectorAll('*')].flatMap(e=>[...e.attributes].filter(a=>/urn:li:(activity|ugcPost)/.test(a.value)).map(a=>({tag:e.tagName,name:a.name,value:a.value.slice(0,200)}))).slice(0,15),
    links:[...document.querySelectorAll('a[href]')].slice(-8).map(a=>({href:a.getAttribute('href'),text:a.textContent?.slice(0,60)})),
    cards:[...document.querySelectorAll('[role="listitem"][componentkey^="update-card-focus"]')].slice(0,2).map(e=>({
      anchors:[...e.querySelectorAll('a')].map(a=>({href:a.getAttribute('href'),text:a.textContent?.slice(0,120),label:a.getAttribute('aria-label')})),
      buttons:[...e.querySelectorAll('button')].map(b=>({text:b.textContent?.slice(0,80),label:b.getAttribute('aria-label')})),
      text:e.innerText.slice(0,600),
    })),
    text:document.body.innerText.slice(0,2000),
  }));
  await page.screenshot({path:"./data/linkedin-diagnostic.png",fullPage:false});
  fs.writeFileSync("./data/linkedin-diagnostic.json",JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
  console.log("Read-only diagnostic complete. No emails sent.");
} finally {await context?.close();release();}
