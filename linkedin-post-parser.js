import { normalizeLinkedInJob } from "./linkedin-jobs.js";

// Use the oldest possible time for rounded ages, so a post is never made newer.
export function publicationFromLabel(label, now = Date.now()) {
  const text=(label || "").trim();
  const match=text.match(/(?:^|\s)(\d+)\s*(minutes?|mins?|m|hours?|hrs?|h)\b/i);
  if (!match) return null;
  const n=Number(match[1]);
  const unit=/^h/i.test(match[2])?3600000:60000;
  if ((unit===3600000 && n>=24) || (unit===60000 && n>=1440)) return null;
  return new Date(now-(n+1)*unit).toISOString();
}

export function hiringPostJob(post, now = Date.now()) {
  const text=post.text || "";
  if (!/\b(hiring|vacanc(?:y|ies)|openings?|looking for|join our team)\b/i.test(text)) return null;
  const title=text.match(/\b(full[ -]?stack(?: developer| engineer)?|mean[ -]stack(?: developer)?|mern[ -]stack(?: developer)?|angular(?: developer)?|react(?:\.?js)?(?: developer)?|front[ -]?end(?: developer| engineer)?)\b/i)?.[0];
  if (!title) return null;
  const emails=[...new Set([...text.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map(m=>m[0].toLowerCase()))];
  // Multiple addresses may belong to different roles; don't guess a recipient.
  if (emails.length!==1) return null;
  const email=emails[0];
  const before=text.toLowerCase().slice(Math.max(0,text.toLowerCase().indexOf(email)-200),text.toLowerCase().indexOf(email));
  if (!/apply|resume|\bcv\b|application|send|share|email/i.test(before)) return null;
  const location=post.location || text.match(/\b(?:India|Indore|Bengaluru|Bangalore|Hyderabad|Pune|Mumbai|Chennai|Jaipur|Surat|Delhi|Noida|Gurugram|Gurgaon|Kochi|Kolkata|Ahmedabad)\b/i)?.[0];
  const globalRemote=/remote worldwide|worldwide remote|remote global|work from anywhere/i.test(text);
  const remote=/\bremote\b/i.test(text);
  const resolvedLocation=globalRemote?"Remote worldwide":location?(remote?`Remote, ${location}`:location):"Eligibility unknown";
  const publishedAt=post.publishedAt || publicationFromLabel(post.ageLabel,now);
  if (!publishedAt) return null;
  const job=normalizeLinkedInJob({url:post.url,title:/developer|engineer/i.test(title)?title:`${title} Developer`,
    company:post.company || "LinkedIn hiring post",location:resolvedLocation,description:text,
    applicationEmail:email,publishedAt});
  job.publicationSource=post.publishedAt?"linkedin.time_datetime":"linkedin.relative_age_conservative";
  return job;
}
