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

Every `/api` route needs a Firebase ID token. The server takes the user's identity from that token and never from the request body.

## Run it locally

You need Node 22 or newer.

```sh
npm install
cp .env.example .env   # then set GEMINI_API_KEY
npm run dev            # http://localhost:3000
```

The app uses the Firebase project in `firebase-applet-config.json`. The server writes to Firestore with [application default credentials](https://cloud.google.com/docs/authentication/provide-credentials-adc), so run `gcloud auth application-default login` with an account that has access to that project.

### Firebase setup

In the Firebase console, under Authentication > Sign-in method, enable **Google** and **Anonymous**. Guest mode needs the second one.

## Tests

The tests need Java 21 or newer for the Firebase emulators. They never touch the real project: accounts and data live in the emulators, and Gemini and career pages are replaced by `tests/support/stub-server.ts`.

```sh
npx playwright install chromium   # once
npm test                          # everything, on desktop and mobile sizes
npm run test:unit                 # fast checks only, no Java needed
npm run lint                      # type check
```

`npm test` uses ports 3000, 4010, 8080 and 9099. CI runs the type check, the build and all tests on every pull request.

## Deploy

```sh
npm run build
NODE_ENV=production npm start     # port 3000
```

Set `GEMINI_API_KEY` in the environment, and give the server's service account access to Firestore.
