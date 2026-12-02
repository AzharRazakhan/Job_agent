export const postCardSelector='[data-urn^="urn:li:activity:"], [data-urn^="urn:li:ugcPost:"], [role="listitem"][componentkey^="update-card-focus"]';

export async function resolvePostUrl(raw, request) {
  let url=new URL(raw);
  for(let hop=0;hop<4;hop++) {
    if(url.protocol!=="https:" || url.username || url.password) throw new Error("Invalid post link.");
    if(["www.linkedin.com","linkedin.com"].includes(url.hostname)) return url.href;
    if(url.hostname!=="lnkd.in") throw new Error("Unexpected short-link destination.");
    const response=await request.get(url.href,{maxRedirects:0,timeout:10000});
    const next=response.headers().location;
    await response.dispose();
    if(!next) throw new Error("LinkedIn short link did not provide a redirect.");
    url=new URL(next,url);
  }
  throw new Error("Too many LinkedIn post redirects.");
}

// Runs inside the browser; supports both legacy and the currently observed layout.
export function extractPostCard(el) {
  const all=el.innerText || el.textContent || "";
  const body=el.querySelector('.update-components-text, .feed-shared-update-v2__description');
  const age=el.querySelector('.update-components-actor__sub-description, .feed-shared-actor__sub-description');
  const ageLine=all.split('\n').find(line=>/^\s*\d+\s*(?:minutes?|mins?|m|hours?|hrs?|h|days?|d)\s*(?:•.*)?$/i.test(line));
  let text=body?.innerText || body?.textContent;
  if(!text) {
    const follow=all.indexOf('\nFollow\n');
    text=follow>=0?all.slice(follow+8):ageLine?all.slice(all.indexOf(ageLine)+ageLine.length):all;
  }
  const urn=el.getAttribute('data-urn');
  const link=el.querySelector('a[href*="/feed/update/"], a[href*="/posts/"]');
  return {text,ageLabel:age?.textContent || ageLine || "",
    publishedAt:el.querySelector('time[datetime]')?.getAttribute('datetime'),
    url:urn?`https://www.linkedin.com/feed/update/${urn}/`:link?.href || null};
}

export async function copyPostUrl(page,card) {
  const menu=card.getByRole('button',{name:/open control menu for post|more actions/i}).first();
  if(!await menu.count()) return null;
  try {
    // Capture only this public Copy-link action, without changing the OS clipboard.
    await page.evaluate(()=>{
      window.__jobAgentCopiedUrl=null;
      window.__jobAgentClipboardWrite=navigator.clipboard.writeText;
      navigator.clipboard.writeText=function(text){window.__jobAgentCopiedUrl=text;return Promise.resolve();};
    });
    await menu.click({timeout:5000});
    const copy=page.getByText(/^copy link to post$/i).first();
    await copy.waitFor({state:"visible",timeout:5000});
    await copy.click();
    await page.waitForFunction(()=>typeof window.__jobAgentCopiedUrl==='string',{},{timeout:3000});
    return await page.evaluate(()=>window.__jobAgentCopiedUrl);
  } catch {return null;}
  finally {
    await page.evaluate(()=>{
      if(window.__jobAgentClipboardWrite) navigator.clipboard.writeText=window.__jobAgentClipboardWrite;
      delete window.__jobAgentClipboardWrite;delete window.__jobAgentCopiedUrl;
    }).catch(()=>{});
    await page.keyboard.press('Escape').catch(()=>{});
  }
}
