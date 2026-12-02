import nodemailer from "nodemailer";
import { existsSync } from "node:fs";
import { isRecentJob } from "./job-freshness.js";

export function mailTransport(env = process.env) {
  for (const key of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"]) {
    if (!env[key]?.trim()) throw new Error(`Set ${key} in .env to enable email.`);
  }
  const port = Number(env.SMTP_PORT || 465);
  if (![465, 587].includes(port)) throw new Error("SMTP_PORT must be 465 or 587.");
  return nodemailer.createTransport({host:env.SMTP_HOST,port,secure:port === 465,
    requireTLS:port === 587,auth:{user:env.SMTP_USER,pass:env.SMTP_PASS},
    connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000});
}

export function recruiterMessage(profile, job, from) {
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(job.applicationEmail || "")) throw new Error("An explicit application email from the listing is required.");
  if (!existsSync(profile.resumePath)) throw new Error("Resume file is missing.");
  const name = `${profile.firstName} ${profile.lastName}`;
  const company=job.company === "LinkedIn hiring post" ? " advertised in your LinkedIn post" : ` at ${job.company}`;
  return {from,to:job.applicationEmail,subject:`Application: ${job.title} — ${name}`.replace(/[\r\n]/g," "),
    text:`Hello,\n\nI would like to apply for the ${job.title} position${company}.\n\n${profile.summary || ""}\n\nMy resume is attached.\n${profile.linkedin || ""}\n\nRegards,\n${name}\n${profile.email}\n${profile.phone || ""}\n\nJob reference: ${job.url}`,
    attachments:[{filename:"Resume.pdf",path:profile.resumePath}]};
}

export async function sendRecruiterApplication(profile, job) {
  if (!isRecentJob(job)) throw new Error("Job is older than 24 hours or publication date is unknown; email not sent.");
  const transport = mailTransport();
  const message = recruiterMessage(profile, job, process.env.SMTP_FROM || process.env.SMTP_USER);
  const result = await transport.sendMail(message);
  if (!result.accepted?.length) throw new Error("SMTP server did not accept the application email.");
  return {ok:true,status:"email_sent"};
}

export async function sendDigest(jobs) {
  if (!jobs.length || process.env.EMAIL_NOTIFICATIONS !== "true") return false;
  if (!process.env.NOTIFY_EMAIL) throw new Error("Set NOTIFY_EMAIL to receive job updates.");
  const result = await mailTransport().sendMail({from:process.env.SMTP_FROM || process.env.SMTP_USER,
    to:process.env.NOTIFY_EMAIL,subject:`Job assistant: ${jobs.length} updates`,
    text:jobs.map(j=>`${j.title} @ ${j.company}\nMethod: ${j.application_method==='easy_apply'?'LinkedIn Easy Apply':'Employer form / email / manual'}\nScore: ${j.score}; Status: ${j.status}\n${j.reason}\n${j.url}\n${j.application_error || ""}`).join("\n\n")});
  if (!result.accepted?.length) throw new Error("SMTP server did not accept the notification email.");
  return true;
}
