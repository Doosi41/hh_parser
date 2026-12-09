import {defaultSettings} from './defaults.js';
import {safeSettings} from './validation.js';
import type {CustomizationSettings} from '../themes/registry.js';

export const SETTINGS_KEY='gridjobs-appearance-v1';
export function loadSettings():CustomizationSettings {
  try{return safeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY)??'null'));}catch{return {...defaultSettings};}
}
export function saveSettings(settings:CustomizationSettings):void {
  try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));}catch{/* Storage may be unavailable. */}
  applySettings(settings);
  window.dispatchEvent(new CustomEvent('gridjobs:appearance',{detail:settings}));
}
export function applySettings(settings:CustomizationSettings):void {
  const root=document.documentElement;
  root.dataset.theme=settings.theme;
  root.dataset.cardStyle=settings.preset;
  root.dataset.density=settings.density;
  root.dataset.brandColors=String(settings.brandColors);
  root.dataset.animations=String(settings.animations);
  root.dataset.logos=String(settings.logos);
  root.dataset.skills=String(settings.skills);
  root.dataset.salary=String(settings.salary);
  root.dataset.date=String(settings.date);
  root.style.setProperty('--grid-columns',String(settings.columns));
  root.style.setProperty('--card-radius',`${settings.radius}px`);
  root.style.setProperty('--card-scale',String(settings.cardScale));
  root.style.setProperty('--text-scale',String(settings.textScale));
}
