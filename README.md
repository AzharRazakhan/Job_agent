# Job Agent (Node.js)

## Setup
1. `npm install && npm run setup`
2. Copy `_.env.example` to `.env` (PowerShell: `Copy-Item _.env.example .env`) and set `GEMINI_API_KEY` to your Gemini API key.
3. Edit `profile.json` (your details, target roles, company board tokens)
4. Put your resume at `data/resume.pdf`
5. `npm start`

## How it works
After changing your profile, run `npm run rescore` to reconsider previously skipped jobs
from the currently available India listings, including scores below 60. This uses Gemini
again and follows the normal application flow for qualifying jobs. Reviewed, submitted,
and other previously handled application records remain excluded; no history is deleted.
Regular `npm start` continues to skip low-scoring records.

discover (Greenhouse/Lever public APIs) -> AI fit score -> Playwright autofill -> SQLite tracker

Temporary Gemini failures are retried twice with increasing delays before trying
`FALLBACK_MODEL` (default: `gemini-3.5-flash-lite`). The last successful model
is reused for the rest of the run to avoid repeating retries against an overloaded
model. Set `MODEL` and `FALLBACK_MODEL` in `.env` to choose the models. If both fail, jobs remain
eligible for the next run. Run recovery checks with `node --test gemini-request.test.js`.

## Safety defaults
- `MIN_SCORE=60`: jobs scoring 60–70 and higher qualify.
- Only listings with an explicit India location or recognized Indian city are processed.
  Generic remote listings are excluded because India eligibility is unknown. The city list
  in `job-policy.js` can be extended for additional locations.
- Previously skipped jobs above the current minimum are reconsidered on the next run.
- `MAX_APPLICATIONS_PER_RUN=10` limits qualifying attempts, including failures and manual links.
- REVIEW_MODE=true: fills the form, you check it and submit manually.
- Unknown questions are never guessed; they are flagged for you.
- Run-level cap and random delays between applications.
- Set REVIEW_MODE=false only after you trust it on a few real forms.

Run local checks with `node --test gemini-request.test.js job-policy.test.js`.
Greenhouse forms are prepared sequentially in review mode. Lever listings require manual
application; Naukri and LinkedIn integration is not implemented. A reviewed form is not
proof of a successful submission.

## Next steps
- Lever form filler
- Gmail API: parse job-alert emails + send "email me your resume" applications from LinkedIn posts
- Telegram notifications for approvals
