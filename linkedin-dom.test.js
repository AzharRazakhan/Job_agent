import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { extractPostCard,postCardSelector,resolvePostUrl } from "./linkedin-dom.js";

test("resolves LinkedIn short URLs and rejects unrelated destinations",async()=>{
  const request={get:async()=>({headers:()=>({location:"https://www.linkedin.com/posts/test-activity-123"}),dispose:async()=>{}})};
  assert.equal(await resolvePostUrl("https://lnkd.in/p/example",request),"https://www.linkedin.com/posts/test-activity-123");
  const bad={get:async()=>({headers:()=>({location:"https://unrelated.example/job"}),dispose:async()=>{}})};
  await assert.rejects(resolvePostUrl("https://lnkd.in/p/example",bad),/Unexpected/);
});

test("extracts the observed componentkey layout without legacy classes",async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage();
    await page.setContent(`<div role="listitem" componentkey="update-card-focus123FeedType_FLAGSHIP_SEARCH">
      <h2>Feed post</h2><div>Recruiter</div><div>5h •</div><div>Follow</div>
      <div>We're hiring Full Stack Developer in Hyderabad. Send resume to hiring@example.com.</div>
      <button>… more</button></div>`);
    const card=page.locator(postCardSelector);
    assert.equal(await card.count(),1);
    const post=await card.evaluate(extractPostCard);
    assert.equal(post.ageLabel.trim(),"5h •");
    assert.match(post.text,/hiring Full Stack/);
    assert.doesNotMatch(post.text,/Recruiter/);
    assert.equal(post.url,null);
    await page.setContent(`<div data-urn="urn:li:activity:123"><div class="update-components-actor__sub-description">2h •</div><div class="update-components-text">Hiring Angular Developer</div></div>`);
    const legacy=await page.locator(postCardSelector).evaluate(extractPostCard);
    assert.equal(legacy.url,"https://www.linkedin.com/feed/update/urn:li:activity:123/");
  }finally{await browser.close();}
});
