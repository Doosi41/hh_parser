import {setupLanguage,t} from './language.js';
import {themePresets,type CustomizationSettings} from './themes/registry.js';
import {defaultSettings} from './customization/defaults.js';
import {loadSettings,saveSettings,applySettings} from './customization/storage.js';
import {parseSettings} from './customization/validation.js';
import {renderPreview} from './customization/preview.js';

let settings=loadSettings();
const presets=document.querySelector<HTMLElement>('#preset-list')!;
const preview=document.querySelector<HTMLElement>('#live-preview')!;
const message=document.querySelector<HTMLElement>('#studio-message')!;
const presetName=document.querySelector<HTMLElement>('#preview-preset-name')!;
const presetNameFor=(id:string)=>themePresets.find(item=>item.id===id)?.name??id;

function makePresetButtons(){
  presets.replaceChildren(...themePresets.map(preset=>{
    const button=document.createElement('button');button.type='button';button.className='preset-option';button.setAttribute('role','radio');button.dataset.preset=preset.id;
    const sample=document.createElement('span');sample.className='preset-sample';sample.dataset.cardStyle=preset.id;
    for(let i=0;i<3;i++){const card=document.createElement('i');card.className='preset-sample-card';card.innerHTML='<b></b><span></span><span></span>';sample.append(card);}
    const title=document.createElement('strong');title.textContent=preset.name;const desc=document.createElement('span');desc.className='preset-description';desc.textContent=t(preset.description);
    button.append(sample,title,desc);button.onclick=()=>update({...settings,preset:preset.id});return button;
  }));
}
function reflectControls(){
  for(const key of ['theme','columns','pageSize','radius','cardScale','textScale','density'] as const){const input=document.querySelector<HTMLInputElement|HTMLSelectElement>(`#${key}`)!;input.value=String(settings[key]);}
  for(const key of ['brandColors','animations','logos','salary'] as const)document.querySelector<HTMLInputElement>(`#${key}`)!.checked=settings[key];
  document.querySelector<HTMLOutputElement>('#radius-value')!.textContent=`${settings.radius}px`;
  document.querySelector<HTMLOutputElement>('#card-scale-value')!.textContent=`${Math.round(settings.cardScale*100)}%`;
  document.querySelector<HTMLOutputElement>('#text-scale-value')!.textContent=`${Math.round(settings.textScale*100)}%`;
  for(const button of presets.querySelectorAll<HTMLButtonElement>('.preset-option')){const selected=button.dataset.preset===settings.preset;button.setAttribute('aria-checked',String(selected));button.classList.toggle('selected',selected);}
}
function render(){
  applySettings(settings);reflectControls();renderPreview(preview,settings);presetName.textContent=presetNameFor(settings.preset);
  document.querySelector<HTMLMetaElement>('#theme-color')!.content=settings.theme==='light'?'#eeede9':'#101114';
}
function update(next:CustomizationSettings){
  settings=next;
  const persisted=saveSettings(settings);
  render();
  message.textContent=t(persisted?'Appearance saved on this device.':'Could not save appearance settings. Changes will not persist.');
  return persisted;
}
function refreshLanguage(){
  document.title=t('Customize GRIDJOBS');
  message.textContent='';
  makePresetButtons();
  render();
}
setupLanguage(refreshLanguage);
refreshLanguage();
for(const key of ['theme','columns','pageSize','radius','cardScale','textScale','density'] as const){document.querySelector<HTMLInputElement|HTMLSelectElement>(`#${key}`)!.addEventListener('input',event=>{
  const value=(event.currentTarget as HTMLInputElement|HTMLSelectElement).value;
  update({...settings,[key]:key==='columns'||key==='pageSize'||key==='radius'||key==='cardScale'||key==='textScale'?Number(value):value} as CustomizationSettings);
});}
for(const key of ['brandColors','animations','logos','salary'] as const)document.querySelector<HTMLInputElement>(`#${key}`)!.onchange=event=>update({...settings,[key]:(event.currentTarget as HTMLInputElement).checked});
document.querySelector<HTMLButtonElement>('#reset-settings')!.onclick=()=>{
  if(update({...defaultSettings}))message.textContent=t('Default appearance restored.');
};
document.querySelector<HTMLButtonElement>('#save-settings')!.onclick=()=>{
  if(!update(settings))return;
  const previous=document.referrer?new URL(document.referrer):null;
  if(previous?.origin===location.origin && previous.pathname!=='/customize' && history.length>1)history.back();
  else location.assign('/');
};
document.querySelector<HTMLButtonElement>('#export-settings')!.onclick=()=>{
  const blob=new Blob([JSON.stringify(settings,null,2)+'\n'],{type:'application/json'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='gridjobs-appearance.json';link.click();URL.revokeObjectURL(link.href);message.textContent=t('Configuration exported.');
};
document.querySelector<HTMLInputElement>('#import-settings')!.onchange=async event=>{
  const input=event.currentTarget as HTMLInputElement;const file=input.files?.[0];if(!file)return;
  if(file.size>32_768){message.textContent=t('Import rejected: configuration file is too large.');input.value='';return;}
  const parsed=parseSettings(await file.text());if(!parsed){message.textContent=t('Import rejected: this is not a valid GRIDJOBS appearance configuration.');input.value='';return;}
  if(update(parsed))message.textContent=t('Configuration imported and saved.');
  input.value='';
};
