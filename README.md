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

In the Firebase console, under Authentication > Sign-in method, enable **Google**.

### Switch the features on

Features that cost money or call other services are **off until you set their limits**. With nothing set, CV reading and job scans answer "unavailable".

| Feature | Prefix |
| --- | --- |
| Read an uploaded CV file | `CV_FILE` |
| Turn CV text into a profile (Gemini) | `CV_AI` |
| Scan job boards | `JOB_REFRESH` |
| Cover letters, interview prep and other AI tools; reading pasted links with AI | `OPTIONAL_AI` |

Each prefix needs three variables: `_ENABLED=true`, `_USER_DAILY_LIMIT` (1 to 20) and `_GLOBAL_DAILY_LIMIT` (1 to 1000). `.env.example` lists them all.

Adding a job by link is on by default, with 20 links per user and 1000 in total a day. Lower that with `JOB_LINK_USER_DAILY_LIMIT` and `JOB_LINK_GLOBAL_DAILY_LIMIT`. Set `JOB_SEARCH_AI_ENABLED=true` to let Gemini search the web when a scan finds fewer than five jobs.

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

## Deploy

```sh
npm run build
NODE_ENV=production npm start     # port 3000
```

Set `GEMINI_API_KEY` and the feature limits above in the environment, and give the server's service account access to Firestore.
