import test from "node:test";
import assert from "node:assert/strict";
import { publicationFromLabel, hiringPostJob } from "./linkedin-post-parser.js";
import { isRecentJob } from "./job-freshness.js";
import { locationEligibility } from "./job-policy.js";
const now=Date.parse("2026-11-23T12:00:00Z");
const post={url:"https://www.linkedin.com/feed/update/urn:li:activity:123456789/",ageLabel:"4h • Visible to anyone",text:"We are hiring Full Stack Developer in Hyderabad. React, Angular, Node.js. Interested candidates can share resumes at: hiring@example.com"};

test("rounded publication ages use conservative lower bounds",()=>{
  assert.equal(publicationFromLabel("4h •",now),"2026-11-23T07:00:00.000Z");
  assert.equal(publicationFromLabel("15 minutes ago",now),"2026-11-23T11:44:00.000Z");
  for(const label of ["1d","24h","Reposted","Yesterday",""]) assert.equal(publicationFromLabel(label,now),null);
});
test("hiring posts produce dated jobs with a source-provided email",()=>{
  const job=hiringPostJob(post,now);
  assert.equal(job.applicationEmail,"hiring@example.com");
  assert.equal(job.location,"Hyderabad");
  assert.equal(isRecentJob(job,now),true);
  assert.equal(locationEligibility(job).eligible,true);
});
test("excludes unknown dates, non-hiring posts and ambiguous recipients",()=>{
  assert.equal(hiringPostJob({...post,ageLabel:"1d"},now),null);
  assert.equal(hiringPostJob({...post,text:"Angular is useful. Contact me: hiring@example.com"},now),null);
  assert.equal(hiringPostJob({...post,text:post.text+" or other@example.com"},now),null);
});
test("unclear remote location does not authorize applications",()=>{
  const job=hiringPostJob({...post,text:"Hiring React Developer, remote. Send CV to hiring@example.com"},now);
  assert.equal(locationEligibility(job).eligible,false);
});
