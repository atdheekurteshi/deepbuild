# DACH Job Matcher

Upload a CV and get scored job matches in Austria, Germany and Switzerland, with direct links to apply. Users can also add a job they found themselves by pasting its link, and track their applications.

## How it works

| Part | Where |
| --- | --- |
| Web app (React, Vite, Tailwind) | `src/` |
| API and static hosting (Express) | `server.ts`, `server/` |
| Job sources and scoring | `server/jobSources/` |
| Data and access rules (Firestore) | `firestore.rules`, `firebase-blueprint.json` |
| AI features (Gemini) | prompts in `server.ts` |

Every `/api` route needs a Firebase ID token. The server takes the user's identity from that token and rejects a request that names another account. Processing also needs the consent stored in the user's profile.

## Run it locally

You need Node 22 or newer.

```sh
npm install
cp .env.example .env   # then set GEMINI_API_KEY
npm run dev            # http://localhost:3000
```

The app uses the Firebase project in `firebase-applet-config.json`. The server writes to Firestore with [application default credentials](https://cloud.google.com/docs/authentication/provide-credentials-adc), so run `gcloud auth application-default login` with an account that has access to that project.

In the Firebase console, under Authentication > Sign-in method, enable **Google** and **Anonymous**. Anonymous sign-in is what "Try it as a guest" uses.

### Switch the features on

Features that cost money or call other services are **off until you set their limits**. With nothing set, CV reading and job scans answer "unavailable".

| Feature | Prefix |
| --- | --- |
| Read an uploaded CV file | `CV_FILE` |
| Turn CV text into a profile (Gemini) | `CV_AI` |
| Scan job boards | `JOB_REFRESH` |
| Cover letters, interview prep and other AI tools; reading pasted links with AI | `OPTIONAL_AI` |

Each prefix needs three variables: `_ENABLED=true`, `_USER_DAILY_LIMIT` (1 to 20) and `_GLOBAL_DAILY_LIMIT` (1 to 1000). `.env.example` lists them all.

Guests together can use at most half of each global limit, because anyone can open a new guest session to get fresh personal limits.

Adding a job by link is on by default, with 20 links per user and 1000 in total a day. Lower that with `JOB_LINK_USER_DAILY_LIMIT` and `JOB_LINK_GLOBAL_DAILY_LIMIT`. Set `JOB_SEARCH_AI_ENABLED=true` to let Gemini search the web when a scan finds fewer than five jobs.

## User data

- **Deletion:** users delete their account and everything stored about them under "GDPR & Privacy". Guests are deleted when they leave.
- **Retention:** accounts that were unused for longer than their owner chose (30 days, 90 days, 1 year or never) are deleted once a day. In production, incoming requests start this clean-up. The clock starts with the first run, so older data stays for at least 30 more days.
- **Consent:** users can withdraw it at any time, and nothing is processed without it.

## Admin screen

It shows feedback, reported jobs, job sources, and the profiles of users who allowed support access. To make someone an admin, copy their user UID from Authentication > Users in the Firebase console, and add an empty document with that UID as its ID to the `admins` collection in Firestore. The Admin button appears after a reload.

## Imprint

Austria and Germany require an imprint. Fill in `OPERATOR` in `src/legal.ts` and the link appears in the footer. The terms of use are in the same file.

## Tests

The tests need Java 21 or newer for the Firebase emulators. They never touch the real project: accounts and data live in the emulators, and Gemini and career pages are replaced by `tests/support/stub-server.ts`.

```sh
npx playwright install chromium   # once
npm test                          # everything
npm run test:e2e                  # user journeys on desktop and mobile sizes
npm run test:node                 # all other checks, no Java needed
npm run lint                      # type check
```

`npm run test:e2e` uses ports 3000, 4010, 8080 and 9099. CI runs the type check, the build and all tests on every pull request.

## Load test

```bash
npm run load -- --users 100                  # 100 people arrive within 10 seconds
npm run load -- --users 300 --guests 0 --limits 20,1000
npm run load:model                           # estimate for up to 1 million people
```

Each simulated person opens the app, signs in, reads a CV, scans for jobs, writes a letter and reopens the results. It uses the Firebase emulators and stand-ins for Gemini and the job boards, so it costs nothing and touches no real data. It empties the emulator's database first. On Linux as root, each server gets 1 CPU and 1 GiB like on Cloud Run. The sizes and delays of the stand-ins are assumptions, in `tests/load/world-settings.mjs`.

## Deploy

Open [Google Cloud Shell](https://shell.cloud.google.com/?project=gen-lang-client-0087553994&show=terminal) with the account that owns the Google project, and run:

```sh
d=$(mktemp -d) && git clone --depth 1 https://github.com/atdheekurteshi/deepbuild "$d" && bash "$d/deploy/cloud-run.sh"
```

[`deploy/cloud-run.sh`](deploy/cloud-run.sh) asks for a Gemini key the first time, or creates one, and then does the rest: it publishes `firestore.rules`, builds the app, starts it on Cloud Run with 5 uses per person and 100 in total a day for each feature, and allows Google and guest sign-in from its address. Run it again to put a new version online. It needs billing on the Google project.

The `Dockerfile` also runs anywhere else. The server then needs the variables above, credentials with the roles **Cloud Datastore User** and **Firebase Authentication Admin**, and its address under Authentication > Settings > Authorized domains.

Without Docker: `npm run build`, then `npm start`. The port is `PORT`, or 3000.
