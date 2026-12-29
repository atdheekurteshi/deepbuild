export const PROCESSING_CONSENT_ERROR='Allow CV processing in your privacy settings first. Your saved jobs have not changed.';
export function hasProcessingConsent(profile:any){return !!profile&&profile.privacySettings?.cvProcessingConsent===true&&typeof profile.privacySettings.gdprAcceptedAt==='string'&&Number.isFinite(Date.parse(profile.privacySettings.gdprAcceptedAt));}
export function requireProcessingConsent(profile:unknown){if(!hasProcessingConsent(profile))throw Error(PROCESSING_CONSENT_ERROR);}
