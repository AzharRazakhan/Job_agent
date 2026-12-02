import { GoogleGenAI } from "@google/genai";
import { createGenerator } from "./gemini-request.js";

let ai;
const getAI = () => {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error("Set GEMINI_API_KEY in .env before running npm start.");
  }
  return ai ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: 45000 } });
};
const MODEL = process.env.MODEL || "gemini-3.8-flash";
const FALLBACK_MODEL = process.env.FALLBACK_MODEL || "gemini-3.5-flash-lite";
const generate = createGenerator(getAI, [MODEL, FALLBACK_MODEL]);

const parse = (t) => JSON.parse(t.replace(/```json|```/g, "").trim());

export async function scoreJob(profile, job) {
  const res = await generate({
    model: MODEL,
    contents:
      `CANDIDATE:\n${JSON.stringify({
        summary: profile.summary,
        skills: profile.skills,
        targetRoles: profile.targetRoles,
        targetLocations: profile.targetLocations,
        years: profile.facts.yearsOfExperience,
      })}\n\nJOB:\n${job.title} @ ${job.company} (${job.location})\n${job.description}`,
    config: {
      systemInstruction:
        'You are a strict job-fit evaluator. Reply ONLY with JSON: {"score":0-100,"reason":"one sentence"}.',
      responseMimeType: "application/json",
    },
  });
  const result = parse(res.text);
  if (!Number.isFinite(result.score) || result.score < 0 || result.score > 100
      || typeof result.reason !== "string") {
    throw new Error("Gemini returned an invalid job score.");
  }
  return result;
}

// Answers a custom form question ONLY from the profile facts. Returns null if unsure.
export async function answerQuestion(profile, question) {
  const res = await generate({
    model: MODEL,
    contents: `FACTS:\n${JSON.stringify(profile)}\n\nQUESTION: ${question}`,
    config: {
      systemInstruction:
        "Answer the job-application question using ONLY the provided facts. If the facts do not contain the answer, reply exactly: UNKNOWN. Never invent information. Keep it short.",
    },
  });
  const a = (res.text || "").trim();
  return a === "UNKNOWN" || !a ? null : a;
}
