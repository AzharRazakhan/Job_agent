import test from "node:test";
import assert from "node:assert/strict";
import { readSettings, isIndiaJob, shouldReconsider, matchesTargetRole } from "./job-policy.js";

test("software searches exclude finance jobs before scoring", () => {
  const profile = { targetRoles: ["Full Stack Developer", "Angular Developer"] };
  for (const title of ["Senior Software Engineer", "Backend Engineer", "SDE II", "Angular Developer", "Fullstack Engineer"]) {
    assert.equal(matchesTargetRole({ title }, profile), true, title);
  }
  for (const title of ["Accounts Payable Manager", "Area Collections Manager", "Fraud Analyst", "Content Writer"]) {
    assert.equal(matchesTargetRole({ title }, profile), false, title);
  }
  assert.equal(matchesTargetRole({ title: "Finance Manager" }, { targetRoles: ["Finance Manager"] }), true);
});

test("rescore revisits low-scoring skips but excludes application history", () => {
  const skipped = { status: "skipped", score: 0, reason: "Role mismatch" };
  assert.equal(shouldReconsider(skipped, 60), false);
  assert.equal(shouldReconsider(skipped, 60, true), true);
  for (const status of ["submitted", "reviewed_by_user", "manual", "matched", "needs_review", "error"]) {
    assert.equal(shouldReconsider({ status, score: 90 }, 60, true), false);
  }
  assert.equal(shouldReconsider(undefined, 60), true);
  assert.equal(shouldReconsider({ status: "scoring_error" }, 60), true);
  assert.equal(shouldReconsider({ status: "skipped", score: 65 }, 60), true);
});

test("60 through 70 and higher qualify at the default threshold", () => {
  const { minScore, maxApplications } = readSettings({});
  assert.equal(minScore, 60);
  assert.equal(maxApplications, 10);
  assert.deepEqual([59, 60, 65, 70, 90].filter((score) => score >= minScore), [60, 65, 70, 90]);
});

test("rejects invalid limits rather than silently removing the cap", () => {
  for (const value of ["0", "-1", "abc", "1.5"]) {
    assert.throws(() => readSettings({ MAX_APPLICATIONS_PER_RUN: value }));
  }
  assert.throws(() => readSettings({ MIN_SCORE: "101" }));
});

test("requires an explicit India location", () => {
  for (const location of ["Bengaluru, Karnataka", "Remote, India", "Pune", "Delhi NCR"]) {
    assert.equal(isIndiaJob({ location }), true);
  }
  for (const location of ["Remote", "London", "Indiana, USA", ""]) {
    assert.equal(isIndiaJob({ location }), false);
  }
});
