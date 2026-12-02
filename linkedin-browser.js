import "dotenv/config";
import fs from "node:fs";
import { chromium } from "playwright";
import { createInterface } from "node:readline/promises";
import { hiringPostJob } from "./linkedin-post-parser.js";
import { acquireLock } from "./run-lock.js";
import { postCardSelector, extractPostCard, copyPostUrl, resolvePostUrl } from "./linkedin-dom.js";

const session="./data/linkedin-browser";
export async function searchLinkedInPosts(profile) {
  if (!fs.existsSync("./data/linkedin-session-ready")) throw new Error("Run npm run linkedin:login once and complete login in the separate browser.");
  const release=acquireLock("./data/linkedin-browser.lock");
  let context;
  try {
    context=await chromium.launchPersistentContext(session,{headless:true});
    const page=context.pages()[0] || await context.newPage();
    const queries=process.env.LINKEDIN_SEARCH_QUERIES?.split("|").map(q=>q.trim()).filter(Boolean)
      || profile.targetRoles.map(role=>`hiring ${role}`);
    const maxQueries=Number(process.env.LINKEDIN_MAX_SEARCHES || 6);
    if (!Number.isInteger(maxQueries) || maxQueries<1 || maxQueries>10) throw new Error("LINKEDIN_MAX_SEARCHES must be 1–10.");
    const scrollPasses=Number(process.env.LINKEDIN_SCROLL_PASSES || 3);
    const maxPosts=Number(process.env.LINKEDIN_MAX_POSTS_PER_SEARCH || 30);
    if(!Number.isInteger(scrollPasses) || scrollPasses<1 || scrollPasses>20) throw new Error("LINKEDIN_SCROLL_PASSES must be 1–20.");
    if(!Number.isInteger(maxPosts) || maxPosts<1 || maxPosts>100) throw new Error("LINKEDIN_MAX_POSTS_PER_SEARCH must be 1–100.");
    const jobs=new Map();
    for (const query of queries.slice(0,maxQueries)) {
      const url=new URL("https://www.linkedin.com/search/results/content/");
      url.searchParams.set("keywords",query);
      url.searchParams.set("datePosted",JSON.stringify(["past-24h"]));
      await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:30000});
      if (/login|checkpoint|authwall|challenge/i.test(page.url())) throw new Error("LinkedIn login/challenge requires your attention. Rerun linkedin:login; no bypass attempted.");
      const cards=page.locator(postCardSelector);
      try { await cards.first().waitFor({state:"attached",timeout:15000}); }
      catch {
        const text=await page.locator('body').innerText();
        const reason=/no results|no posts found/i.test(text)?"No search results":/sign in|join now|security verification/i.test(text)?"Login or verification required":"Unrecognized page layout";
        fs.writeFileSync('./data/linkedin-search-diagnostic.json',JSON.stringify({query,url:page.url(),title:await page.title(),reason,checkedAt:new Date().toISOString()},null,2));
        console.warn(`[linkedin] ${reason} for '${query}'. See data/linkedin-search-diagnostic.json.`);
        continue;
      }
      // Limited scrolling; no stealth plugins, challenge bypass, or private APIs.
      for (let scroll=0;scroll<scrollPasses;scroll++) {
        await page.mouse.wheel(0,1200);
        await page.waitForTimeout(1000);
      }
      const count=Math.min(await cards.count(),maxPosts);
      const stats={cards:count,noDate:0,noEmail:0,noUrl:0,notHiringOrAmbiguous:0,accepted:0};
      for (let i=0;i<count;i++) {
        const card=cards.nth(i);
        const more=card.getByRole("button",{name:/^(?:…\s*)?(?:see )?more$/i}).first();
        if (await more.isVisible().catch(()=>false)) await more.click().catch(()=>{});
        const post=await card.evaluate(extractPostCard);
        if(!post.ageLabel && !post.publishedAt) {stats.noDate++;continue;}
        if(!post.text.includes('@')) {stats.noEmail++;continue;}
        if(!post.url) post.url=await copyPostUrl(page,card);
        if (!post.url) {stats.noUrl++;continue;}
        try {
          post.url=await resolvePostUrl(post.url,context.request);
          const job=hiringPostJob(post);
          if(job){jobs.set(job.id,job);stats.accepted++;}else stats.notHiringOrAmbiguous++;
        } catch(error) {
          stats.notHiringOrAmbiguous++;
          let origin="invalid URL";try{const parsed=new URL(post.url);origin=`${parsed.protocol}//${parsed.hostname}${parsed.pathname}`;}catch{}
          console.warn(`[linkedin] Skipped malformed post: ${error.message} (${origin})`);
        }
      }
      console.log(`[linkedin/search] '${query}': ${JSON.stringify(stats)}`);
    }
    const result=[...jobs.values()];
    fs.writeFileSync("./data/linkedin-search-results.json",JSON.stringify(result,null,2));
    return result;
  } finally {await context?.close();release();}
}

if (process.argv.includes("--login")) {
  const release=acquireLock("./data/linkedin-browser.lock");
  let context;
  const prompt=createInterface({input:process.stdin,output:process.stdout});
  try {
    context=await chromium.launchPersistentContext(session,{headless:false});
    const page=context.pages()[0] || await context.newPage();
    await page.goto("https://www.linkedin.com/feed/",{waitUntil:"domcontentloaded"});
    await prompt.question("Sign in manually in this browser, finish any verification, then press Enter here: ");
    await page.goto("https://www.linkedin.com/feed/",{waitUntil:"domcontentloaded"});
    if (/login|checkpoint|authwall|challenge/i.test(page.url())) throw new Error("Login is not complete.");
    fs.writeFileSync("./data/linkedin-session-ready",new Date().toISOString());
    console.log("Session saved locally. Run npm run linkedin:preview to inspect discovered posts without sending email.");
  } catch(error) {console.error(error.message);process.exitCode=1;}
  finally {prompt.close();await context?.close();release();}
}
