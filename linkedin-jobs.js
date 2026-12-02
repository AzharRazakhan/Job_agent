import { createHash } from "node:crypto";

export function normalizeLinkedInJob(input) {
  const url = new URL(input.url);
  if (url.protocol !== "https:" || !/^(www\.)?linkedin\.com$/.test(url.hostname) || url.username || url.password) throw new Error("Use an HTTPS LinkedIn job or hiring-post URL.");
  const jobId = url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/)?.[1];
  if (!jobId && !/^\/(posts\/|feed\/update\/)/.test(url.pathname)) throw new Error("Use a specific job or post, not a search page.");
  for (const key of ["title", "company", "location", "description"]) {
    if (typeof input[key] !== "string" || !input[key].trim()) throw new Error(`Missing ${key}. Copy it from the listing/post.`);
  }
  url.search = ""; url.hash = "";
  const publishedAt = input.publishedAt?.trim() || null;
  if (publishedAt && (!/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(publishedAt) || !Number.isFinite(Date.parse(publishedAt)))) throw new Error("publishedAt must be an ISO timestamp with timezone, copied from the original posting.");
  const applicationEmail = input.applicationEmail?.trim();
  if (applicationEmail && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(applicationEmail)) throw new Error("Enter one valid application email copied from the job/post.");
  let applicationUrl;
  if (input.applicationUrl?.trim()) {
    const target = new URL(input.applicationUrl);
    if (target.protocol !== "https:" || target.username || target.password) throw new Error("Application URL must be HTTPS without credentials.");
    applicationUrl = target.href;
  }
  const job = {
    id: `li-${jobId || createHash("sha256").update(url.href).digest("hex").slice(0, 24)}`,
    source: "linkedin", url: url.href, applicationUrl, applicationEmail,
    applicationMethod: input.applicationMethod === "easy_apply" && jobId ? "easy_apply" : null,
    publishedAt, publicationSource: publishedAt ? "user_provided" : null,
    title: input.title.trim(), company: input.company.trim(), location: input.location.trim(),
    description: input.description.trim().slice(0, 12000),
  };
  // Share an ID with the employer feed to avoid applying twice to one opening.
  const target = greenhouseTarget(job);
  if (target) job.id = target.id;
  return job;
}

export function greenhouseTarget(job) {
  if (job.source === "greenhouse") return job;
  if (!job.applicationUrl) return null;
  const url = new URL(job.applicationUrl);
  if (!["job-boards.greenhouse.io", "boards.greenhouse.io"].includes(url.hostname)) return null;
  const match = url.pathname.match(/^\/([a-zA-Z0-9_-]+)\/jobs\/(\d+)\/?$/);
  return match ? { ...job, id: `gh-${match[2]}`, company: match[1], url: url.href } : null;
}
