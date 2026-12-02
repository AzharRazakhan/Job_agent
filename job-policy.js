export function matchesTargetRole(job, profile) {
  const normalize = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const title = normalize(job.title || "");
  const roles = (profile.targetRoles || []).map(normalize);
  if (!roles.length) return true;
  if (roles.some((role) => role && title.includes(role))) return true;
  const softwareProfile = roles.some((role) => /developer|software|frontend|backend|full stack|mean stack|mern stack/.test(role));
  return softwareProfile && /\b(software|developer|front ?end|back ?end|full ?stack|sde|angular|react|node ?js|mean stack|mern stack)\b/.test(title);
}

export function shouldReconsider(job, minScore, rescoreSkipped = false) {
  if (!job || job.status === "scoring_error") return true;
  return job.status === "skipped" && (rescoreSkipped
    || job.score >= minScore || job.reason === "scoring failed");
}

export function readSettings(env = process.env) {
  const minScore = Number(env.MIN_SCORE ?? 60);
  const maxApplications = Number(env.MAX_APPLICATIONS_PER_RUN ?? 10);
  if (!Number.isFinite(minScore) || minScore < 0 || minScore > 100) {
    throw new Error("MIN_SCORE must be between 0 and 100.");
  }
  if (!Number.isInteger(maxApplications) || maxApplications < 1) {
    throw new Error("MAX_APPLICATIONS_PER_RUN must be a positive integer.");
  }
  return { minScore, maxApplications };
}

// Remote alone does not establish that applicants in India are eligible.
export function isIndiaJob(job) {
  return /\b(india|indore|bengaluru|bangalore|hyderabad|pune|mumbai|chennai|jaipur|surat|delhi|noida|gurugram|gurgaon|kochi|cochin|kolkata|ahmedabad|chandigarh|trivandrum|thiruvananthapuram|coimbatore|nagpur|vadodara|bhubaneswar|mysore|mysuru|lucknow|mohali|visakhapatnam)\b/i.test(job.location || "");
}

export function locationEligibility(job) {
  const location = job.location || "";
  const text = `${location}\n${job.description || ""}`;
  const remote = /\bremote\b/i.test(`${location} ${job.title || ""}`)
    || /\b(work remotely|fully remote|100% remote|remote worldwide)\b/i.test(job.description || "");
  if (!remote) return { eligible: isIndiaJob(job), mode: "onsite_or_hybrid", reason: "India location required for onsite/hybrid roles" };
  // Explicit residence restrictions take priority over broad remote language.
  const restrictedLocation = !isIndiaJob(job) && /\b(US|USA|United States|Canada|UK|United Kingdom|Europe|EU|EMEA|Germany|Australia)\b/i.test(location);
  const restriction = /\b(?:US|USA|United States|Canada|UK|United Kingdom|EU|Europe|Australia)[ -]only\b|\b(?:must|need to|have to) (?:be )?(?:based|located|reside|resident|live) in (?:the )?(?:US|USA|United States|Canada|UK|United Kingdom|EU|Europe|Australia)\b/i.test(text);
  if (restrictedLocation || restriction) return { eligible: false, mode: "remote", reason: "Remote role has a country/region restriction outside India" };
  const worldwide = /\b(worldwide|world[ -]wide|global|anywhere)\b/i.test(location)
    || /\b(remote worldwide|worldwide remote|remote anywhere in the world|work from anywhere|globally remote|global remote)\b/i.test(job.description || "");
  const india = isIndiaJob(job) || /\bremote (?:from|within|in) India\b|\bIndia[ -]based\b/i.test(job.description || "");
  return { eligible: worldwide || india, mode: "remote", reason: worldwide ? "Explicit worldwide remote eligibility" : india ? "Remote role explicitly includes India" : "Remote eligibility unclear; verify whether India applicants are accepted" };
}
