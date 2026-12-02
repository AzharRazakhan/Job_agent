import test from "node:test";
import assert from "node:assert/strict";
import { isRecentJob } from "./job-freshness.js";
import { locationEligibility } from "./job-policy.js";

test("strict rolling 24h window excludes old, future and unknown dates",()=>{
  const now=Date.parse("2026-11-23T12:00:00Z");
  for (const publishedAt of ["2026-11-23T11:00:00Z","2026-11-22T12:00:00Z","2026-11-23T16:30:00+05:30"]) assert.equal(isRecentJob({publishedAt},now),true);
  for (const publishedAt of [null,"invalid","2026-11-22T11:59:59Z","2026-11-23T12:00:01Z","2026-11-23T11:00:00"]) assert.equal(isRecentJob({publishedAt},now),false);
  assert.equal(isRecentJob({updated_at:"2026-11-23T11:00:00Z"},now),false);
});
test("remote matching requires explicit India or worldwide eligibility",()=>{
  for (const location of ["Remote, India","Remote - Worldwide","Remote, Global","Bengaluru, India"]) assert.equal(locationEligibility({location}).eligible,true,location);
  for (const location of ["Remote - US","Remote, Europe","Remote, Canada","Remote","London"]) assert.equal(locationEligibility({location}).eligible,false,location);
  assert.equal(locationEligibility({location:"Remote",description:"Work from anywhere"}).eligible,true);
  assert.equal(locationEligibility({location:"Remote",description:"We serve customers worldwide"}).eligible,false);
  assert.equal(locationEligibility({location:"Remote worldwide",description:"Applicants must be based in the United States"}).eligible,false);
});
