#!/usr/bin/env bash
# Puts the app online on Google Cloud Run, or updates it. Safe to run again after a failure.
# Made for Google Cloud Shell, which is already signed in: https://shell.cloud.google.com
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT=$(jq -r .projectId firebase-applet-config.json)
DATABASE=$(jq -r .firestoreDatabaseId firebase-applet-config.json)
REGION=${REGION:-europe-west1}
SERVICE=deepbuild
SECRET=deepbuild-gemini-key
SETTINGS=()
ACCOUNT=deepbuild-app@$PROJECT.iam.gserviceaccount.com

step() { printf '\n==> %s\n' "$*"; }
stop() { printf '\nStopped: %s\n' "$*" >&2; exit 1; }
g() { gcloud --project "$PROJECT" --quiet "$@"; }
# Calls a Google API as the signed-in person: api METHOD URL [JSON]
api() {
  curl -sS --fail-with-body -X "$1" "$2" -H "Authorization: Bearer $(gcloud auth print-access-token)" \
    -H "x-goog-user-project: $PROJECT" -H "Content-Type: application/json" ${3:+--data "$3"}
}
# New accounts and permissions take a moment to reach all of Google.
retry() {
  for _ in 1 2 3 4 5; do "$@" >/dev/null 2>&1 && return; sleep "${RETRY_SECONDS:-6}"; done
  "$@" >/dev/null
}

step "Checking the Google project $PROJECT"
NUMBER=$(g projects describe "$PROJECT" --format='value(projectNumber)') \
  || stop "this Google account can't open the project. Switch to the account that owns it and run this again."
g services enable cloudbilling.googleapis.com
has_billing() { [ "$(g billing projects describe "$PROJECT" --format='value(billingEnabled)')" = True ]; }
retry has_billing \
  || stop "Cloud Run needs billing. Turn it on at https://console.cloud.google.com/billing/linkedaccount?project=$PROJECT and run this again."

step "Turning on the Google services the app needs"
g services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com firestore.googleapis.com identitytoolkit.googleapis.com \
  firebaserules.googleapis.com iam.googleapis.com generativelanguage.googleapis.com

step "Storing the Gemini key"
if g secrets versions describe latest --secret "$SECRET" >/dev/null 2>&1; then
  echo "Using the key that is already stored."
else
  echo "Press Enter to create a new key, or paste one from https://aistudio.google.com/apikey. It stays hidden."
  read -rsp "Gemini key: " KEY </dev/tty; echo
  KEY=$(tr -d '[:space:]' <<<"$KEY")
  if [ -z "$KEY" ]; then
    g services enable apikeys.googleapis.com
    find_key() { g services api-keys list --filter 'displayName="Deepbuild Gemini"' --limit 1 --format 'value(name)'; }
    # Google rejects keys that aren't limited to the Gemini API.
    [ -n "$(find_key)" ] || g services api-keys create --display-name "Deepbuild Gemini" \
      --api-target service=generativelanguage.googleapis.com >/dev/null 2>&1 || stop "Google did not create a key. Run this again and paste one."
    KEY=$(g services api-keys get-key-string "$(find_key)" --format 'value(keyString)')
  fi
  key_works() { curl -sS --fail -H @- https://generativelanguage.googleapis.com/v1beta/models <<<"x-goog-api-key: $KEY"; }
  retry key_works \
    || stop "Google did not accept this key. Nothing was stored. Run this again with a new one."
  g secrets describe "$SECRET" >/dev/null 2>&1 || g secrets create "$SECRET" --replication-policy automatic
  printf %s "$KEY" | g secrets versions add "$SECRET" --data-file=-
fi

step "Creating the app's own service account"
g iam service-accounts describe "$ACCOUNT" >/dev/null 2>&1 || g iam service-accounts create deepbuild-app --display-name "Deepbuild app"
for role in roles/datastore.user roles/firebaseauth.admin; do
  retry g projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$ACCOUNT" --role "$role" --condition None
done
retry g secrets add-iam-policy-binding "$SECRET" --member "serviceAccount:$ACCOUNT" --role roles/secretmanager.secretAccessor
# Newer Google projects don't let the build account build until it has this role.
retry g projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$NUMBER-compute@developer.gserviceaccount.com" \
  --role roles/run.builder --condition None

# Before the app, so the new version never runs with the old rules.
step "Publishing the database access rules"
RELEASE=projects/$PROJECT/releases/cloud.firestore/$DATABASE
RULESET=$(api POST "https://firebaserules.googleapis.com/v1/projects/$PROJECT/rulesets" \
  "$(jq -n --rawfile rules firestore.rules --arg database "firestore.googleapis.com/projects/$NUMBER/databases/$DATABASE" '{source: {files: [{name: "firestore.rules", content: $rules}]}, attachment_point: $database}')" | jq -er .name)
api PATCH "https://firebaserules.googleapis.com/v1/$RELEASE" \
    "$(jq -n --arg name "$RELEASE" --arg set "$RULESET" '{release: {name: $name, rulesetName: $set}}')" >/dev/null 2>&1 \
  || api POST "https://firebaserules.googleapis.com/v1/projects/$PROJECT/releases" \
    "$(jq -n --arg name "$RELEASE" --arg set "$RULESET" '{name: $name, rulesetName: $set}')" >/dev/null

step "Building and starting the app. This takes several minutes."
LIMITS=JOB_LINK_USER_DAILY_LIMIT=20,JOB_LINK_GLOBAL_DAILY_LIMIT=1000
for feature in CV_FILE CV_AI JOB_REFRESH OPTIONAL_AI; do
  LIMITS+=,${feature}_ENABLED=true,${feature}_USER_DAILY_LIMIT=5,${feature}_GLOBAL_DAILY_LIMIT=100
done
# Later runs keep limits that were changed in the Cloud Run console.
g run services describe "$SERVICE" --region "$REGION" >/dev/null 2>&1 || SETTINGS=(--set-env-vars "$LIMITS")
g run deploy "$SERVICE" --source . --region "$REGION" --service-account "$ACCOUNT" --allow-unauthenticated \
  --memory 1Gi --max-instances 3 --update-secrets "GEMINI_API_KEY=$SECRET:latest" "${SETTINGS[@]}"
URL=$(g run services describe "$SERVICE" --region "$REGION" --format='value(status.url)')

# Cloud Run gives every app two addresses.
step "Allowing sign-in from the new addresses"
CONFIG=https://identitytoolkit.googleapis.com/admin/v2/projects/$PROJECT
DOMAINS=$(api GET "$CONFIG/config" | jq -c --arg host "${URL#https://}" --arg other "$SERVICE-$NUMBER.$REGION.run.app" \
  '((.authorizedDomains // []) + [$host, $other]) | unique')
api PATCH "$CONFIG/config?updateMask=signIn.anonymous.enabled,authorizedDomains" \
  "$(jq -n --argjson domains "$DOMAINS" '{signIn: {anonymous: {enabled: true}}, authorizedDomains: $domains}')" >/dev/null
if [ "$(api GET "$CONFIG/defaultSupportedIdpConfigs/google.com" 2>/dev/null | jq -r .enabled)" != true ]; then
  echo "Google sign-in is off. Turn it on at https://console.firebase.google.com/project/$PROJECT/authentication/providers"
fi

step "Checking the app"
curl -sS --fail --retry 5 --retry-all-errors -o /dev/null "$URL" \
  || stop "the app was built, but $URL doesn't open for visitors. Send this message to Claude."
printf '\nDone. Your app is live at %s\n' "$URL"
