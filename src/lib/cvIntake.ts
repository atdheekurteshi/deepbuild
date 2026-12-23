export const MAX_CV_BYTES=5*1024*1024;
export const MAX_CV_TEXT=20000;
export function cvText(input:unknown):string {
 if(typeof input!=='string' || !input.trim() || input.length>MAX_CV_TEXT || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/.test(input))throw new Error('Use readable CV text up to 20,000 characters.');
 return input.trim();
}
export function cvFileKind(name:string,mime:string,size:number) {
 if(!Number.isSafeInteger(size) || size<1 || size>MAX_CV_BYTES)throw new Error('Choose a nonempty CV file up to 5 MB.');
 const ext=name.toLowerCase().split('.').pop(),type=mime.split(';')[0].trim().toLowerCase();
 const expected=ext==='pdf'?'application/pdf':ext==='docx'?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':ext==='txt'?'text/plain':ext==='md'?'text/markdown':null;
 if(!expected || (type && type!=='application/octet-stream' && type!==expected && !(ext==='md' && type==='text/plain')))throw new Error('Use a PDF, DOCX, UTF-8 TXT or Markdown CV with matching file type.');
 return ext as 'pdf'|'docx'|'txt'|'md';
}
export function parsedCv(input:unknown) {
 if(!input || typeof input!=='object' || Array.isArray(input))throw new Error('The parsed CV is incomplete. Please retry.');
 const v=input as Record<string,any>;
 for(const key of ['fullName','email'])if(typeof v[key]!=='string' || v[key].length>300)throw new Error('Invalid CV identity fields.');
 if(!v.fullName.trim() || !['junior','mid','senior','lead','executive'].includes(v.seniority))throw new Error('Invalid CV profile.');
 for(const key of ['skills','languages'])if(!Array.isArray(v[key]) || v[key].length>100 || v[key].some((x:any)=>typeof x!=='string' || !x.trim() || x.length>200))throw new Error('Invalid CV skills or languages.');
 if(v.locationPreference!==undefined && (typeof v.locationPreference!=='string' || v.locationPreference.length>300))throw new Error('Invalid CV location.');
 if(!Array.isArray(v.experience) || v.experience.length>100 || v.experience.some((x:any)=>!x || ['title','company','startDate','endDate','description'].some(k=>typeof x[k]!=='string' || x[k].length>4000)))throw new Error('Invalid CV experience.');
 if(typeof v.parsingConfidence!=='number' || !Number.isFinite(v.parsingConfidence) || v.parsingConfidence<0 || v.parsingConfidence>1)throw new Error('Invalid CV confidence.');
 // Copy only fields that the parser is allowed to supply; ownership/privacy are client-controlled.
 return {fullName:v.fullName,email:v.email,seniority:v.seniority,skills:[...v.skills],languages:[...v.languages],experience:v.experience.map((x:any)=>({title:x.title,company:x.company,startDate:x.startDate,endDate:x.endDate,description:x.description})),locationPreference:v.locationPreference??'',parsingConfidence:v.parsingConfidence};
}
