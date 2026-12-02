export function backgroundAction(job, hasForm, env = process.env) {
  if(job.applicationMethod==='easy_apply' && env.EASY_APPLY_AUTO_SUBMIT==='true')return 'easy_apply';
  if (job.applicationEmail && env.EMAIL_APPLY === "true") return "email";
  if (hasForm && env.AUTO_APPLY === "true" && env.REVIEW_MODE === "false") return "form";
  return "ready";
}

export function assistantSettings(env = process.env) {
  const interval = Number(env.CHECK_INTERVAL_MINUTES ?? 30);
  const maxDaily = Number(env.MAX_APPLICATIONS_PER_DAY ?? 10);
  const maxJobs = Number(env.MAX_JOBS_PER_CYCLE ?? 25);
  if (!Number.isFinite(interval) || interval < 5 || interval > 1440) throw new Error("CHECK_INTERVAL_MINUTES must be 5–1440.");
  if (!Number.isInteger(maxDaily) || maxDaily < 1) throw new Error("MAX_APPLICATIONS_PER_DAY must be a positive integer.");
  if (!Number.isInteger(maxJobs) || maxJobs < 1) throw new Error("MAX_JOBS_PER_CYCLE must be a positive integer.");
  return { interval, maxDaily, maxJobs };
}
