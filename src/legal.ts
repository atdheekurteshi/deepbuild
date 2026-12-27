/**
 * Who runs the app. Austria and Germany require this on every business website.
 * The app shows an "Imprint" link once the name, address and email are filled in.
 */
export const OPERATOR = {
  name: "",
  address: "",
  email: "",
};
export const hasImprint = !!(OPERATOR.name && OPERATOR.address && OPERATOR.email);

/** Plain-language terms that match what the app does. Have a lawyer check them before charging money. */
export const TERMS: { title: string; text: string }[] = [
  { title: "What this service does", text: "DACH Matcher reads the CV text you give it, looks for jobs in Austria, Germany and Switzerland, and scores how well they fit you. It never applies to a job for you." },
  { title: "Beta version", text: "The service is a beta. Features can change, have daily limits or be unavailable at times." },
  { title: "Job listings", text: "Listings come from company career pages and job systems, or from links you add. They can be out of date or wrong. Always check the original listing before you apply. We are not a party to any application or job contract." },
  { title: "AI results", text: "Scores, summaries, cover letters and interview tips are partly made by AI and can contain mistakes. Check them before you use them. They don't guarantee an interview or a job." },
  { title: "Your part", text: "Only upload a CV that is yours, or that you are allowed to use. Don't try to get around the daily limits, access other people's data or disrupt the service." },
  { title: "Your data", text: "Your CV text and job preferences are used to find and score jobs, and only if you agree. AI features send them to Google's Gemini service. You choose how long your data is kept, and you can delete your account and data at any time under \"GDPR & Privacy\"." },
  { title: "Guest sessions", text: "A guest session lives only in the browser you started it in. When you leave guest mode, its data is deleted." },
];
