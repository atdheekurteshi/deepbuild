export const PROCESSING_CONSENT_ERROR='CV processing consent is required. Review your privacy settings before requesting new processing. Your saved results are unchanged.';
export function hasProcessingConsent(profile:any){return !!profile&&profile.privacySettings?.cvProcessingConsent===true&&typeof profile.privacySettings.gdprAcceptedAt==='string'&&Number.isFinite(Date.parse(profile.privacySettings.gdprAcceptedAt));}
export function requireProcessingConsent(profile:unknown){if(!hasProcessingConsent(profile))throw Error(PROCESSING_CONSENT_ERROR);}
