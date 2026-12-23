export const SAVED_RESULTS_HEADER='X-Job-Saved-Results';
/** Only a fixed code can select user-visible copy; header prose is never displayed. */
export function savedResultsWarning(value:string|null):string|null {
 return value==='partial'?'Some saved results could not be restored. Your saved records have not been changed. Try refreshing the search.':null;
}
