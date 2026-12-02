import fs from "node:fs";
import { createInterface } from "node:readline/promises";
import { normalizeLinkedInJob } from "./linkedin-jobs.js";

const destination = "./data/linkedin-jobs.json";
let prompt;
try {
  let entries;
  const fileIndex = process.argv.indexOf("--file");
  if (fileIndex !== -1) {
    if (!process.argv[fileIndex + 1]) throw new Error("Provide a JSON file after --file.");
    const input = JSON.parse(fs.readFileSync(process.argv[fileIndex + 1], "utf8").replace(/^\uFEFF/, ""));
    entries = Array.isArray(input) ? input : [input];
  } else {
    prompt = createInterface({ input: process.stdin, output: process.stdout });
    console.log("Copy a LinkedIn job or hiring post. Import does not submit applications.");
    const input = {};
    for (const [key, label] of [
      ["url", "LinkedIn job/post URL"], ["title", "Job title"], ["company", "Company"],
      ["location", "Location as stated"], ["description", "Description/post text (one line)"],
      ["applicationUrl", "External application URL (Enter to skip)"],
      ["applicationEmail", "Application email explicitly listed in the post (Enter to skip)"],
      ["publishedAt", "Original publication time, ISO with timezone (Enter if unknown; excluded from strict 24h matching)"],
    ]) input[key] = await prompt.question(`${label}: `);
    entries = [input];
  }
  const imported = entries.map(normalizeLinkedInJob);
  const existing = fs.existsSync(destination) ? JSON.parse(fs.readFileSync(destination, "utf8")) : [];
  const merged = new Map(existing.map((job) => [job.id, job]));
  for (const job of imported) merged.set(job.id, job);
  fs.mkdirSync("./data", { recursive: true });
  fs.writeFileSync(`${destination}.tmp`, JSON.stringify([...merged.values()], null, 2) + "\n");
  fs.renameSync(`${destination}.tmp`, destination);
  console.log(`Imported/updated ${imported.length} jobs. Run npm run discover to preview or npm start to score.`);
} catch (error) {
  console.error(`Import failed: ${error.message}`);
  process.exitCode = 1;
} finally { prompt?.close(); }
