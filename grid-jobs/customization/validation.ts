import {themePresets,type CardPreset,type CustomizationSettings} from '../themes/registry.js';
import {defaultSettings} from './defaults.js';

const presets=new Set<string>(themePresets.map(item=>item.id));
export function validateSettings(input:unknown):CustomizationSettings|null {
  if (!input || typeof input!=='object' || Array.isArray(input)) return null;
  const value=input as Record<string,unknown>;
  const allowed=new Set(['version','theme','preset','columns','pageSize','radius','cardScale','textScale','density','brandColors','animations','logos','skills','salary','date']);
  if(Object.keys(value).some(key=>!allowed.has(key)))return null;
  if (value.version!==1 || !presets.has(String(value.preset))) return null;
  if (!['light','dark','system'].includes(String(value.theme)) || !['compact','comfortable','spacious'].includes(String(value.density))) return null;
  if (![1,2,3,4].includes(Number(value.columns)) || !Number.isFinite(value.radius) || !Number.isFinite(value.cardScale) || !Number.isFinite(value.textScale)) return null;
  const pageSize=value.pageSize===undefined?defaultSettings.pageSize:Number(value.pageSize);
  if(![6,9,12,18,24,36].includes(pageSize))return null;
  for (const key of ['brandColors','animations','logos','skills','salary','date']) if (typeof value[key]!=='boolean') return null;
  return {
    version:1,theme:value.theme as CustomizationSettings['theme'],preset:value.preset as CardPreset,
    columns:Number(value.columns) as CustomizationSettings['columns'],pageSize:pageSize as CustomizationSettings['pageSize'],radius:clamp(value.radius as number,0,32),
    cardScale:clamp(value.cardScale as number,.85,1.15),textScale:clamp(value.textScale as number,.85,1.2),
    density:value.density as CustomizationSettings['density'],brandColors:value.brandColors as boolean,
    animations:value.animations as boolean,logos:value.logos as boolean,skills:value.skills as boolean,
    salary:value.salary as boolean,date:value.date as boolean,
  };
}
function clamp(value:number,min:number,max:number){return Math.min(max,Math.max(min,value));}
export function parseSettings(text:string):CustomizationSettings|null {
  try{return validateSettings(JSON.parse(text));}catch{return null;}
}
export function safeSettings(input:unknown):CustomizationSettings {
  return validateSettings(input) ?? {...defaultSettings};
}
