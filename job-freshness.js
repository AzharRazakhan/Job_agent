const DAY = 24 * 60 * 60 * 1000;

export function isRecentJob(job, now = Date.now()) {
  if (typeof job.publishedAt !== "string" || !/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(job.publishedAt)) return false;
  const published = Date.parse(job.publishedAt);
  return Number.isFinite(published) && published <= now && now - published <= DAY;
}
