import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { shouldReconsider } from "./job-policy.js";
mkdirSync("./data", { recursive: true });
const db = new Database("./data/jobs.db");
db.exec(`CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY, source TEXT, company TEXT, title TEXT, url TEXT,
  score INTEGER, reason TEXT, status TEXT, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
)`);
if (!db.prepare("PRAGMA table_info(jobs)").all().some((column) => column.name === "application_error")) {
  db.exec("ALTER TABLE jobs ADD COLUMN application_error TEXT");
}
for (const column of ["published_at","work_mode","application_method"]) {
  if (!db.prepare("PRAGMA table_info(jobs)").all().some((item)=>item.name === column)) db.exec(`ALTER TABLE jobs ADD COLUMN ${column} TEXT`);
}
export const failedApplication = (id) => db.prepare("SELECT 1 FROM jobs WHERE id=? AND status='error'").get(id);
db.exec(`CREATE TABLE IF NOT EXISTS notifications (job_id TEXT, status TEXT, updated_at TEXT,
 PRIMARY KEY(job_id,status,updated_at));
 CREATE TABLE IF NOT EXISTS application_attempts (id INTEGER PRIMARY KEY, job_id TEXT, day TEXT)`);
db.exec(`CREATE TABLE IF NOT EXISTS recruiter_email_attempts
 (recipient TEXT,day TEXT,job_id TEXT,PRIMARY KEY(recipient,day))`);
export const reserveRecruiterEmail = (recipient,id) => db.prepare("INSERT OR IGNORE INTO recruiter_email_attempts VALUES (?,?,?)")
  .run(recipient.trim().toLowerCase(),indiaDay(),id).changes === 1;
export const storedJob = (id) => db.prepare("SELECT * FROM jobs WHERE id=?").get(id);
const indiaDay = () => new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export const dailyAttempts = () => db.prepare("SELECT COUNT(*) AS count FROM application_attempts WHERE day=?").get(indiaDay()).count;
export const recordAttempt = (id) => db.prepare("INSERT INTO application_attempts(job_id,day) VALUES (?,?)").run(id,indiaDay());
export const pendingNotifications = () => db.prepare(`SELECT j.* FROM jobs j LEFT JOIN notifications n
 ON n.job_id=j.id AND n.status=j.status AND n.updated_at=j.updated_at
 WHERE n.job_id IS NULL AND j.status IN ('ready','easy_apply_ready','manual','submitted','email_sent','email_unconfirmed','email_sending','error','needs_review','application_limit','submission_unconfirmed')`).all();
export const markNotified = (jobs) => db.transaction(() => {
  const insert = db.prepare("INSERT OR IGNORE INTO notifications VALUES (?,?,?)");
  for (const job of jobs) insert.run(job.id,job.status,job.updated_at);
})();
export const seen = (id, minScore = 60, rescoreSkipped = false) =>
  !shouldReconsider(db.prepare("SELECT status, score, reason FROM jobs WHERE id=?").get(id),
    minScore, rescoreSkipped);
export const save = (j) =>
  db.prepare(`INSERT OR REPLACE INTO jobs (id,source,company,title,url,score,reason,status,published_at,work_mode,application_method)
              VALUES (@id,@source,@company,@title,@url,@score,@reason,@status,@publishedAt,@workMode,@applicationMethod)`).run({publishedAt:null,workMode:null,applicationMethod:null,...j});
export const setStatus = (id, status, error = null) =>
  db.prepare("UPDATE jobs SET status=?, application_error=?, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(status, error, id);
