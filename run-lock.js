import fs from "node:fs";
import { randomUUID } from "node:crypto";

export function acquireLock(path) {
  fs.mkdirSync("./data", {recursive:true});
  const token = randomUUID();
  for (let attempt=0; attempt<2; attempt++) {
    try {
      fs.writeFileSync(path,JSON.stringify({pid:process.pid,token}),{flag:"wx"});
      return () => {
        try { if (JSON.parse(fs.readFileSync(path,"utf8")).token === token) fs.unlinkSync(path); } catch {}
      };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const existing = JSON.parse(fs.readFileSync(path,"utf8"));
      try { process.kill(existing.pid,0); }
      catch (check) { if (check.code === "ESRCH") { fs.unlinkSync(path); continue; } throw check; }
      throw new Error(`Another assistant/job run is active (PID ${existing.pid}).`);
    }
  }
  throw new Error("Unable to acquire job-run lock.");
}
