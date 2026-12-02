import fs from "node:fs";
import { spawn } from "node:child_process";
const command=process.argv[2];
fs.mkdirSync("./data",{recursive:true});
let active=false;
try {
  const lock=JSON.parse(fs.readFileSync("./data/assistant.lock","utf8"));
  process.kill(lock.pid,0);active=true;
} catch {}
if (command === "status") {
  console.log(active?"Assistant process is running.":"Assistant process is not running.");
  if (fs.existsSync("./data/assistant-status.json")) console.log(fs.readFileSync("./data/assistant-status.json","utf8"));
} else if (command === "stop") {
  fs.writeFileSync("./data/assistant-stop","");
  console.log("Stop requested. The assistant will stop its current cycle.");
} else if (command === "start") {
  if (active) {console.log("Assistant is already running.");process.exit(0);}
  fs.rmSync("./data/assistant-stop",{force:true});
  const output=fs.openSync("./data/assistant.log","a");
  const child=spawn(process.execPath,["assistant.js"],{cwd:process.cwd(),detached:true,windowsHide:true,stdio:["ignore",output,output]});
  child.once("error",error=>{console.error(error.message);process.exitCode=1;});
  child.unref();fs.closeSync(output);
  console.log("Background launch requested. Check npm run assistant:status and data/assistant.log for startup results.");
} else {throw new Error("Use start, stop, or status.");}
