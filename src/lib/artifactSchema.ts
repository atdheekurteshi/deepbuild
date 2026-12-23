export const ARTIFACT_SCHEMA_ERROR='The tool returned an incomplete result. Your saved results are unchanged. Please try again.';
export const MAX_ARTIFACT_BYTES=128000;
type Shape=Record<string,'text'|'score'|{list:'text'|Shape;min?:number}>;
const list={list:'text'} as const;
export const artifactShapes:Record<string,Shape>={
 cv_tailored:{summary:'text',reorderedSkills:list,tailoredBullets:list,missingKeywords:list,exaggerationWarnings:list,atsExportText:'text'},
 interview_prep:{hrQuestions:{list:{q:'text',advice:'text'}},technicalQuestions:{list:{q:'text',topic:'text'}},roleSpecificQuestions:{list:{q:'text',context:'text'}},gapsAndChallenges:{list:{gap:'text',challenge:'text',suggestedDefense:'text'}},answerStructure:'text',starExamples:{list:{situation:'text',task:'text',action:'text',result:'text'}},salaryAdvice:'text',followUpEmail:'text'},
 cover_letter:{subjectLine:'text',salutation:'text',openingHook:'text',coreValueParagraph:'text',dachCultureFit:'text',closingAndCallToAction:'text',fullLetterFormatted:'text',pitch60s:'text'},
 salary_benchmark:{country:'text',estimatedGrossRangeYearly:'text',monthlyStructure:'text',estimatedNetMonthly:'text',keyNegotiationPoints:list,negotiationScriptGerman:'text',negotiationScriptEnglish:'text'},
 skill_gap:{overallMatchScore:'score',missingRequiredSkills:list,niceToHaveGaps:list,roadmapDays:{list:{day:'text',focus:'text',action:'text',freeResource:'text'},min:1},cvEnhancementTips:list},
 cold_outreach:{xingMessageGerman:'text',linkedInMessageEnglish:'text',followUpMessage:'text',keyHooksUsed:list},
 visa_guide:{targetCountry:'text',visaCategory:'text',eligibilityStatus:'text',estimatedPointsScore:'text',requiredDocuments:list,nextSteps:list,localRegistrationAdvice:'text'}
};
export function isArtifactType(type:unknown):type is string{return typeof type==='string'&&Object.hasOwn(artifactShapes,type);}
const invalid=():never=>{throw Error(ARTIFACT_SCHEMA_ERROR);};
function text(v:unknown){if(typeof v!=='string'||!v.trim()||v.length>12000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v))return invalid();return v;}
function project(shape:Shape,value:any):any{
 if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))return invalid();
 const out:Record<string,unknown>={};
 for(const [key,rule] of Object.entries(shape)){
  if(!Object.hasOwn(value,key))return invalid();const v=value[key];
  if(rule==='text')out[key]=text(v);
  else if(rule==='score'){if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>100)return invalid();out[key]=v;}
  else {if(!Array.isArray(v)||v.length>40||v.length<(rule.min||0))return invalid();out[key]=v.map(x=>rule.list==='text'?text(x):project(rule.list,x));}
 }return out;
}
export function artifactResult(type:unknown,value:unknown){if(!isArtifactType(type))return invalid();let encoded:string;try{encoded=JSON.stringify(value);}catch{return invalid();}if(!encoded||new TextEncoder().encode(encoded).length>MAX_ARTIFACT_BYTES)return invalid();return project(artifactShapes[type],value);}
export function parseArtifactText(type:unknown,value:unknown){if(typeof value!=='string'||new TextEncoder().encode(value).length>MAX_ARTIFACT_BYTES)return invalid();const trimmed=value.trim();const fenced=trimmed.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/);let decoded:unknown;try{decoded=JSON.parse(fenced?fenced[1]:trimmed);}catch{return invalid();}return artifactResult(type,decoded);}
