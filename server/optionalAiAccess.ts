import type {RequestHandler} from 'express';
import {refreshLimits,requireRefreshBudget,type RefreshLimits} from './refreshBudget';
import {requireRefreshOwner} from './refreshAuth';
import {requireStoredProcessingConsent} from './processingConsent';
export const optionalAiLimits=(env:Record<string,string|undefined>)=>refreshLimits({JOB_REFRESH_ENABLED:env.OPTIONAL_AI_ENABLED,JOB_REFRESH_USER_DAILY_LIMIT:env.OPTIONAL_AI_USER_DAILY_LIMIT,JOB_REFRESH_GLOBAL_DAILY_LIMIT:env.OPTIONAL_AI_GLOBAL_DAILY_LIMIT});
export function requireOptionalAiEnabled(enabled:()=>boolean):RequestHandler{return(_req,res,next)=>{res.setHeader('Cache-Control','no-store');if(!enabled())return res.status(503).json({error:'Optional AI tools are unavailable. Your saved data has not changed.'});next();};}
export function optionalAiAccess(deps:{enabled:()=>boolean;verify:(token:string)=>Promise<{uid:string}>;readProfile:(uid:string)=>Promise<any>;limits:()=>RefreshLimits|null;reserve:(uid:string,limits:RefreshLimits)=>Promise<boolean>}):RequestHandler[]{return[requireOptionalAiEnabled(deps.enabled),requireRefreshOwner(deps.verify),requireStoredProcessingConsent(deps.readProfile),requireRefreshBudget({limits:deps.limits,reserve:deps.reserve})];}
