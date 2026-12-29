export const SAVED_RESULTS_HEADER='X-Job-Saved-Results';
/** Only a fixed code can select user-visible copy; header prose is never displayed. */
export function savedResultsWarning(value:string|null):string|null {
 return value==='partial'?"We couldn't load some of your saved jobs. Nothing was changed. Try searching again.":null;
}
