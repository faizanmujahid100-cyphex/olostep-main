# Cyphex Scout

Scout is a multi-user business research app for agencies. A persistent Node worker discovers public websites, verifies quotations, ranks opportunities and drafts proposals for human review. It never sends outreach. A fresh workspace contains no leads.

## Run locally

Use Node 22.14+ or 24, npm and an empty PostgreSQL database. Install development dependencies on the build and worker hosts. In PowerShell use npm.cmd and npx.cmd if script execution is restricted.

```powershell
Copy-Item .env.example .env
npm.cmd ci
```

Edit the root .env before starting either process. Use the same settings on both hosts. Keep this file out of version control.

| Setting | Purpose |
| --- | --- |
| DATABASE_URL | PostgreSQL connection string. Neon works with a direct connection string including sslmode=require. Use a direct connection for migrations. |
| OLOSTEP_API_KEY | Server-side Olostep API key. A connected MCP session does not populate this variable. |
| OPENROUTER_API_KEY | Server-side [OpenRouter key](https://openrouter.ai/keys). Planning, analysis and proposal generation use [openrouter/free](https://openrouter.ai/docs/guides/routing/routers/free-models-router) exclusively. Legacy model and Neon AI credentials are ignored. Olostep and Google Maps usage remain separate. |

```powershell
npm.cmd run auth:setup
npm.cmd run dev
```

### Private workspaces

Run `npm run auth:init` once from a trusted terminal with the direct Neon DATABASE_URL and initial SCOUT_PASSWORD in your local .env. This applies migrations and creates scout only if absent. Remove SCOUT_PASSWORD after initialization. Choose a long unique password before sharing this workspace online. Alternatively use the interactive setup below.

Anyone can create an account at /signup. Each user sees only their own research, leads, exports and proposals. Jobs created before ownership tracking are assigned to the reserved scout account because their original creators were not recorded. Existing invitation codes expire during migration. Stop old workers and retire old web deployments before switching to the new schema. Run npx prisma migrate deploy against the direct Neon URL, then deploy the updated app and worker.

### Owner sign-in

Run `npm run auth:setup` in a private terminal after installation, using the direct Neon DATABASE_URL for the same database as your deployment. This applies pending migrations and prompts for a new password twice without echoing it. Sign in at /login with username **scout**. Running setup again replaces only the scout password and revokes its sessions. Never put this command in a build script.

Use HTTPS in production. On Vercel, set DATABASE_URL and provider keys, deploy the new code and remove the obsolete SCOUT_PASSWORD variable. Sign-in reads the database only. Sessions expire after 12 hours or on sign-out. Eight attempts in a 15-minute window temporarily block sign-in.

The web app processes queued research after responding to the browser. It also checks for stalled work while the workspace is open. For unattended recovery across restarts, run the standalone worker in a second terminal at the same path.

```powershell
npm.cmd run worker
```

Visit http://127.0.0.1:3000. Open Research History and select Results to see saved leads and discovery links. If the model rejects access during planning, Scout uses the category and location to search for candidates and checks the name, city and category against retrieved text. These candidates require manual review, stay below the qualification threshold and receive no automatic proposal. Check the OpenRouter key and free model availability to restore full analysis. Restart running processes after changing .env. Stop both before regenerating Prisma Client on Windows to release the engine file.

For a production build run `npm run build` followed by `npm start` and keep the worker running under a process supervisor. The scripts bind the web server to loopback. Use a trusted TLS reverse proxy, enforce authenticated access and rate limits, and restrict direct access to the origin. Provider accounts and billing remain shared. Set provider spending limits and restrict signup traffic at the hosting layer before opening access publicly.

## Lahore demo

Enter location, category, service and lead count first. Type a search query yourself or choose optional priorities and click **Generate query**. This calls OpenRouter Free only. It does not launch research or send your existing draft. Edit the suggestion or use Undo to restore the previous text. Priorities guide the wording and search, but do not guarantee that a particular contact field is available. Click **Start research** when ready.

For first-website sales, choose **Need a first website**, enter the business category and location, and select Google Search, Google Maps, or both. These fields drive the lookup. Scout uses Olostep's Google Search and Google Maps parsers. Maps-only mode can use search results for candidate names, but requires a Maps listing. A separate Google website check runs in either mode. Each lookup can spend Olostep credits.

Scout rejects known websites, closed Maps listings and inconclusive checks. A candidate needs a public contact plus an opportunity signal such as booking requests, admissions, or reviews. **No website found** describes only the checks performed. Confirm with the owner before offering a site. A search can return fewer leads than requested. For redesign, SEO or marketing work on existing sites, choose **Already have a website** instead.

Use the **No website found** filter in Leads Explorer to separate prospects from historic audits. Email, phone and WhatsApp are independent fields. A public phone number is never assumed to work on WhatsApp. Contact links point to their sources. Missing details are blank in downloads. Listing links are exported separately from websites.

1. Open AI Research and choose **Use Lahore example**. This fills a three-lead brief for private colleges in Lahore. Adjust the count or service if desired. The count field controls the target.
2. Press **Start research**. Watch the stage and reported credits in the results view. Leave the browser or revisit Research History while the worker continues.
3. Select a business name. Review its profile, score components, website findings, quotations and original links. Check the source before pursuing an opportunity.
4. Choose **Open proposal**. Qualified leads receive an English draft automatically. Generate an Urdu version if desired, review and edit it, then save, copy or export as plain text. Regeneration replaces the editor contents. Save before navigating away.
5. Change the pipeline stage on Lead Details and revisit the dashboard. Retry failed or partial jobs from Research History. Retries can use additional credits.

Results depend on accessible websites and verifiable evidence. A shortfall is possible. No example businesses or proposals are seeded.

## Live preview and exports

On Windows, run **Stop Scout.cmd** before updating, then **Start Scout.cmd**. The launcher checks PostgreSQL, tries to install the Google Maps dependency if missing and opens http://127.0.0.1:3102. After a manual dependency install, rebuild with `npm run build` before starting. New data lives in existing JSON reports, so this update needs no migration.

- **AI Research** lets you enable [Map](https://docs.olostep.com/api-reference/maps/create) and selective Crawl. Map ranks up to 12 same-site links. Scout reads at most one additional relevant page before deciding whether to crawl. Expand Site map on Lead Details to review the discovered links separately from evidence.
- **Leads Explorer** updates while a job is running. Choose a business for its preview. CSV and Excel export all rows matching the current job, search and pipeline filter. The files include public contacts, scores, evidence, sources and saved drafts. Handle them as workspace data.
- **Google Maps** uses `@vis.gl/react-google-maps`. Enable Maps JavaScript API and Places API (New) in a billing-enabled Google Cloud project. Put a dedicated, browser-visible key in `GOOGLE_MAPS_BROWSER_KEY` in .env. Restrict it to those APIs and your web origins, including `http://127.0.0.1:3102/*` for the launcher. Restart Scout. Load live map sends the selected name and location to [Google Places](https://developers.google.com/maps/documentation/javascript/place-search) and can incur charges. Check suggested matches manually. No Google data enters scoring. Without a key, use Open in Google Maps.
- **Lead Details** includes [Olostep Answers](https://docs.olostep.com/api-reference/answers/create). Ask a question to replace the lead's previous answer. Scout requires a matching site source. Check the links before using an answer.
- **Website monitor** creates an opt-in [Olostep monitor](https://docs.olostep.com/api-reference/monitors/create) for the lead URL at 09:00 UTC daily. Check updates retrieves up to five events. Filter by Monitored to find watched leads. Scheduled charges continue independently of Scout and are excluded from the job credit counter. Stop monitor deletes the schedule. If an activation request times out, check the Olostep dashboard before trying again.

## Architecture and Olostep integration

- Next.js App Router renders the responsive workspace in app/page.tsx. Tailwind and a local shadcn-style Button using class-variance-authority provide the UI foundation. app/api/scout/route.ts validates mutations with Zod and persists jobs and lead edits via Prisma. The browser polls while a job is active.
- worker.ts claims queued PostgreSQL rows with a conditional update. A heartbeat runs every 20 seconds and another worker can reclaim a job after three minutes of inactivity. Logs contain job IDs, stages and sanitized error types. Retries skip existing domains within the job and recover missing qualified drafts. Separate jobs retain independent research snapshots.
- lib/providers.ts uses an OpenAI-compatible model for search planning, evidence extraction and drafting. Page text and the brief are untrusted model input. The model has no tools or credentials. Provider responses are validated. HTTP 429 and server errors receive bounded retries.
- The worker calls https://api.olostep.com/v1 with bearer authentication. [Search](https://docs.olostep.com/features/search) uses POST /searches for up to three query variants with up to 25 results each. It normalizes hosts and filters invalid links and common social networks.
- [Scrape](https://docs.olostep.com/api-reference/scrapes/create) uses POST /scrapes for public robots.txt as text and the candidate page as Markdown. The cache windows are one day and one hour respectively. Policy checks, unavailable pages and challenge detection can exclude candidates. Use only sites you have permission to research.
- For a page shorter than 1,800 characters, [Crawl](https://docs.olostep.com/api-reference/crawls/create) uses POST /crawls with a three-page limit, depth one, external links disabled and follow_robots_txt enabled. The worker polls GET /crawls/{id}, reads /crawls/{id}/pages and fetches /retrieve by retrieve_id when inline content is unavailable. Crawl failure leaves the original page available.
- Credits are summed from numeric credits_consumed values on creation responses. This is a partial accounting when final crawl charges, failed requests or timeouts are unreported. LLM charges are separate.
- lib/model.ts checks normalized verbatim quotes against their specific source pages. Business name, location and public contact text are checked against retrieved material. Stored reports retain source URLs, findings, score components and contact details. Raw pages are transient. Scout sends excerpts to the configured LLM. Apply an appropriate retention policy to the database.

## Scoring

| Factor | Points |
| --- | --- |
| Business relevance | 20 direct, 10 partial |
| Evidence | 30 confirmed, 17 potential, 0 unknown |
| Service fit | 20 direct, 10 partial |
| Website opportunity | 20 confirmed, 12 potential, 0 unknown |
| Public contact | 10 for a matched contact, otherwise 0 |

The strongest verified finding sets the evidence and opportunity points. Confirmed means direct support, Potential requires follow-up and Unknown means insufficient evidence. High, medium and low confidence correspond to these levels. Qualification begins at 65/100. The score measures opportunity strength and does not estimate conversion probability. Exact quotes verify text, but their interpretation, category fit and proposal wording still require human review. Text alone cannot establish mobile usability or prove a feature is absent.

## Verification

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. Local tests cover URL filtering, input bounds, access rules, evidence and scoring. The Lahore walkthrough is the live integration test and incurs provider charges.

## Searching multiple locations

In AI Research, search for a country. Leave City blank for nationwide research, select a suggested city, or type a city and choose the custom option. Use Add location for additional cities or countries. Choose either nationwide coverage or individual cities within each country. Review any previously written query after changing locations.

Scout splits Total leads evenly across locations in selection order, assigning any remainder to the first locations. Each location needs at least one requested lead. Results may fall short when verified matches are scarce. Each job keeps its location list and each saved lead records its search area separately from the observed business address. Existing single-location jobs remain compatible.
