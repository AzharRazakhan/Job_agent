import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLinkedInJob, greenhouseTarget } from "./linkedin-jobs.js";
const base = {url:"https://www.linkedin.com/jobs/view/123456?trackingId=test",title:"Angular Developer",company:"Example",location:"Pune, India",description:"Angular and TypeScript development."};

test("normalizes and deduplicates LinkedIn tracking URLs", () => {
  const job = normalizeLinkedInJob(base);
  assert.equal(job.id, "li-123456");
  assert.equal(job.url, "https://www.linkedin.com/jobs/view/123456");
  assert.equal(greenhouseTarget(job), null);
});
test("accepts hiring posts without inventing an application endpoint", () => {
  const job = normalizeLinkedInJob({...base,url:"https://www.linkedin.com/posts/recruiter_hiring-activity-12345-abcd"});
  assert.ok(job.id.startsWith("li-"));
  assert.equal(greenhouseTarget(job), null);
});
test("routes explicit Greenhouse links and shares employer job IDs", () => {
  const job = normalizeLinkedInJob({...base,applicationUrl:"https://job-boards.greenhouse.io/example/jobs/789"});
  assert.equal(job.id, "gh-789");
  assert.equal(greenhouseTarget(job).company, "example");
  assert.equal(greenhouseTarget({...job,applicationUrl:"https://job-boards.greenhouse.io.evil.example/example/jobs/789"}), null);
});
test("rejects search pages, missing descriptions and unsafe URLs", () => {
  assert.throws(() => normalizeLinkedInJob({...base,url:"https://www.linkedin.com/jobs/search/"}));
  assert.throws(() => normalizeLinkedInJob({...base,description:""}));
  assert.throws(() => normalizeLinkedInJob({...base,applicationUrl:"javascript:alert(1)"}));
});
