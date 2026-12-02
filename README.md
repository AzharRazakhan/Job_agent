# Job Agent (Node.js)

## LinkedIn Easy Apply

Easy Apply has a separate job-search connector; it does not require a recruiter email.
It searches India listings with Easy Apply and Past 24 hours filters, reads posting
ages and full job descriptions, then uses the same role/location rules and minimum
match score. The current job-card layout and first application dialog were inspected
live. Discovery was verified without submitting an application.

```env
EASY_APPLY_ENABLED=true
EASY_APPLY_AUTO_SUBMIT=true
EASY_APPLY_MAX_SEARCHES=6
EASY_APPLY_JOBS_PER_SEARCH=3
EASY_APPLY_QUERIES=Full Stack Developer|MEAN Stack Developer|MERN Stack Developer|Angular Developer|React Developer|Frontend Developer
```

Automatic submission is separate from `AUTO_APPLY` (employer forms). It uses only
known contact facts and exact question answers supplied in `profile.applicationAnswers`.
General experience is never substituted for skill-specific experience. Unknown required
questions, saved answers that cannot be verified, required consents, unsupported controls,
and verification challenges stop the application and generate a `needs_review` update.
Add an exact question-label/value entry to `applicationAnswers` only when the answer is
true. Phone country code can be derived from an explicit +91 phone number; other dial
codes can be supplied through `phoneCountryCode`. It does not guess missing information.

Commands:

```sh
npm run easy-apply:preview
npm run easy-apply:queue
npm run easy-apply:open -- --id li-ACTUAL_JOB_ID
```

Preview searches without scoring or submitting. The queue shows scores and application
errors. Open fills supported steps and waits for manual review. Add `--auto` to the open
command only to request automatic submission using verified answers. Stop the background
assistant first to avoid simultaneous use of the saved browser profile.

With auto-submit disabled, matches are saved as `easy_apply_ready` and emailed in your
digest. With it enabled, supported applications are attempted within the existing
per-cycle/daily limits. Final confirmation is required for `submitted` status; otherwise
`submission_unconfirmed` blocks automatic retries. No unseen form is assumed supported,
no LinkedIn limits are bypassed, and following a company is not part of the application.
End-to-end live automatic submission has not yet been verified.

## Increase discovery and application volume

The active `.env` controls limits. Increasing them does not create new jobs or
override eligibility, freshness, duplicate prevention, or the minimum score.
Example expanded settings:

```env
MAX_APPLICATIONS_PER_RUN=20
MAX_APPLICATIONS_PER_DAY=20
MAX_JOBS_PER_CYCLE=50
LINKEDIN_MAX_SEARCHES=10
LINKEDIN_SCROLL_PASSES=6
LINKEDIN_MAX_POSTS_PER_SEARCH=50
```

Provide up to ten distinct pipe-separated queries in `LINKEDIN_SEARCH_QUERIES`;
raising the search limit alone does not add queries. Scroll passes and post limits
are upper bounds: LinkedIn may render fewer posts. Deeper searches can increase
cycle duration and API usage. Match rules remain 60+ and the last 24 hours.
Restart the assistant after changing settings. Hiring-post searches and Easy Apply
searches have separate limits; see the Easy Apply settings above.

## LinkedIn hiring-post search (optional)

The browser connector searches hiring posts using your own separate saved login.
LinkedIn prohibits third-party automated access and may restrict an account:
https://www.linkedin.com/help/linkedin/answer/a1341543 . This connector has no
stealth, CAPTCHA bypass, session theft, private API use, or automatic login.
It stops on login/challenge pages. Browser selectors are subject to change.
Both legacy post cards and the observed `componentkey`/list-item layout are supported.
LinkedIn's own short post URLs are resolved before validation. A read-only live
search verified discovery of a recent hiring post with an application email;
this does not establish email delivery or application success.

1. Stop the assistant, then run `npm run linkedin:login`. Sign in yourself in the
   separate browser and press Enter in the terminal after completing verification.
2. Run `npm run linkedin:preview`. This searches but does not send or apply.
3. Set `LINKEDIN_SEARCH_ENABLED=true` in `.env` to include searches in regular cycles.
4. Run `npm run mail:verify` after configuring Gmail. It authenticates without sending.
5. Set `EMAIL_APPLY=true` to enable resume emails for eligible matches, then start
   the assistant. `AUTO_APPLY` is a separate setting for supported web forms.

Use `LINKEDIN_SEARCH_QUERIES` with pipe-separated searches and
`LINKEDIN_MAX_SEARCHES=6` to limit each cycle. The connector inspects at most 30
rendered posts per query. It requires a hiring phrase, one explicit application
email with application context, a usable posting age, and relevant role text.
Reposts with unclear dates, multiple application emails, unclear locations,
and missing dates are excluded. Rounded minute/hour ages are converted
conservatively; `1d` is excluded. A post's age does not establish the original
vacancy date: the job may have been advertised elsewhere before this hiring post.
`data/linkedin-search-results.json` contains the last search results.
Each query reports card counts and exclusion reasons (missing date, email, URL,
or ambiguous/non-hiring text). Run `node linkedin-diagnose.js` for a read-only
local screenshot and page-structure report when the page layout changes.

For startup after Windows login, after configuration and a verified preview, run
`./install-assistant-task.ps1` in PowerShell. This installs a per-user task named
`JobAgentAssistant`. Remove it with
`Unregister-ScheduledTask -TaskName JobAgentAssistant -Confirm:$false`.
No task is installed automatically. An online, awake computer is required;
for continuous availability through PC shutdown, deploy to an always-on host.

## Fresh jobs and remote eligibility

Only jobs with an explicit original publication timestamp within the last rolling
24 hours reach scoring/application preparation. Old, future, invalid, and unknown
dates are excluded. Greenhouse uses `first_published`, never `updated_at`. The
current Lever adapter has no verified publication-date mapping and is excluded
by this strict rule. Imported LinkedIn entries need `publishedAt` in ISO format
with timezone, copied from the posting; an import or alert-arrival time is not proof.
Example format: `2026-11-23T10:00:00+05:30` (use the real publication time).

The location policy includes India onsite/hybrid jobs and remote jobs explicitly
open to India or worldwide. Generic remote/APAC listings with unclear eligibility
and country-restricted US/Europe roles are excluded. Text matching is a heuristic;
the employer's authorization and residency requirements still need verification.
This does not add worldwide onsite eligibility or a new worldwide search provider.
Current employer feeds, imported LinkedIn entries, and the optional LinkedIn post-search
connector are the available sources.

Run `npm run discover` to preview fresh eligible listings; `npm start` scores and
processes them using the existing review/automatic settings. The assistant must be
restarted after changes. No automatic action is enabled merely by adding remote jobs.

## Background assistant

The assistant polls employer feeds and your imported LinkedIn jobs every 30 minutes,
matches India roles, and processes up to 25 jobs per cycle. It queues matches by
default without opening an application browser or waiting for terminal input. Optional
LinkedIn post search requires the setup above; it does not read job-alert emails.

Copy settings from `assistant.env.example` into your existing `.env` (do not replace
your Gemini key). Configure your email provider's SMTP host, port, username, and
SMTP password/app password locally. SMTP support uses Nodemailer:
https://nodemailer.com/smtp . Do not put credentials in chat or example files.

- `EMAIL_NOTIFICATIONS=true` and `NOTIFY_EMAIL=your-address` enable job/result digests.
- `EMAIL_APPLY=true` enables resume emails to the single `applicationEmail` you
  explicitly copied from a job or hiring post. It never guesses recruiter addresses.
- `AUTO_APPLY=true` together with `REVIEW_MODE=false` enables supported form submissions.
  Unanswered required fields block submission. Other sites remain manual tasks.
- `MAX_APPLICATIONS_PER_DAY=10` caps attempts across cycles, using the India calendar day.
  Manual application tasks also count. `MAX_APPLICATIONS_PER_RUN` still limits each run.

Commands:

```sh
npm run assistant:check
npm run assistant:once
npm run assistant:start
npm run assistant:status
npm run assistant:stop
```

`assistant:once` makes real network requests and can send/apply if enabled; the check
command only validates local configuration. `assistant:start` launches a hidden process
on Windows, with logs in `data/assistant.log` and last-cycle status in
`data/assistant-status.json`. It survives closing the terminal, but not a reboot.
Keep the machine awake and online. For startup after login, use Windows Task Scheduler
to run `node.exe` with argument `assistant.js` and this project's folder as "Start in".
The repository does not install a Windows service or scheduled task automatically.

Only one scoring/application run is allowed at a time. Stop the assistant before
running interactive `npm start` or retry commands. Restart it after editing `.env`.
An SMTP-accepted email is recorded as `email_sent`, not a confirmed portal submission.
`email_sending`, `email_unconfirmed`, and `submission_unconfirmed` records require
checking the sent folder/employer site before retrying; they are not automatically resent.
Submitted/reviewed jobs are excluded from future runs. Failed notification deliveries
are retried next cycle without repeating application sends.

## Setup
1. `npm install && npm run setup`
2. Copy `_.env.example` to `.env` (PowerShell: `Copy-Item _.env.example .env`) and set `GEMINI_API_KEY` to your Gemini API key.
3. Edit `profile.json` (your details, target roles, company board tokens)
4. Put your resume at `data/resume.pdf`
5. `npm start`

## How it works
### LinkedIn jobs and hiring posts

Run `npm run import-linkedin` and paste a listing/post URL, title, company,
location, job text, and optional external application URL. For multiple jobs or
multiline descriptions, create a JSON file following `linkedin-import.example.json`
and run `npm run import-linkedin -- --file your-jobs.json`.
The example is fictional; replace its contents before import.

Imported jobs are saved in `data/linkedin-jobs.json` and included in `npm run discover`
and `npm start`, with the same India, role, and minimum-score filters. Explicit
Greenhouse hosted application links use the form filler and share the employer job ID
for deduplication. Imported listings without a verified application method, email instructions, and other sites are manual tasks;
the app prints their link and does not mark them as submitted. Details must be
provided by you in the import workflow. The separate optional browser connector can
search hiring posts after login. Easy Apply uses its separate connector above. Neither feature sends LinkedIn messages.

Run `npm run discover` to inspect current India jobs matching your target role titles.
It does not call Gemini or open application forms. Source errors are reported with
the company board token; a 404 usually means that token is invalid or no longer active.
The configured Greenhouse sources are GitLab, Rubrik, Netskope, Zscaler, and Okta;
their public boards were checked when added. Availability can change.
Clearly unrelated job titles are excluded before scoring. This title filter is a
heuristic; Gemini still checks skills and experience, and no minimum score is guaranteed.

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
- Employer-hosted forms using `name="first_name"` are supported alongside Greenhouse IDs.
  Required dropdowns and consent fields that remain unanswered are flagged for review.
  Automatic submission is recorded as submitted only when a confirmation message appears;
  `submission_unconfirmed` requires checking the employer site before another attempt.
- `MIN_SCORE=60`: jobs scoring 60–70 and higher qualify.
- Listings with an India location or explicit India/worldwide remote eligibility are processed.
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
application; Naukri integration is not implemented. LinkedIn supports manual import and
the optional post-search connector described above. A reviewed form is not
proof of a successful submission.

## Next steps
- Lever form filler
- Gmail API: parse job-alert emails + send "email me your resume" applications from LinkedIn posts
- Telegram notifications for approvals
