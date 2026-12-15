import {button,node,preferences} from './workspace.js';
import {t} from './language.js';

function synced(key:string) {
  return ['grid-saved','grid-activity-v1','grid-profile-skills','grid-viewed','grid-desk','gridjobs-appearance-v1','gridjobs-language'].includes(key)||key.startsWith('grid-note:');
}
function snapshot(){
  return Object.fromEntries(Object.keys(localStorage).filter(synced).map(key=>[key,localStorage.getItem(key)!]));
}
export function syncTools(panel:HTMLElement) {
  const token=node('input');token.type='password';token.autocomplete='off';token.placeholder=t('Private workspace key');
  token.setAttribute('aria-label',token.placeholder);
  const state=node('p');state.role='status';
  const actions=node('div','','desk-actions');
  async function run(action:string) {
    if(!token.value){token.focus();return;}
    const buttons=actions.querySelectorAll('button');
    buttons.forEach(b=>b.disabled=true);
    try {
      state.textContent='…';
      const current=snapshot();
      const payload=action==='alerts'?{
        filters:preferences.searches.filter(s=>s.alert).map(s=>s.filter),following:preferences.following,
        blocked:preferences.blocked,seen:JSON.parse(current['grid-viewed']??'[]')
      }:action==='upload'?current:undefined;
      const response=await fetch('/api/jobs?workspace='+action,{
        method:payload?'POST':'GET',cache:'no-store',
        headers:{authorization:'Bearer '+token.value.trim(),'Content-Type':'application/json'},
        body:payload?JSON.stringify(payload):undefined
      });
      if(!response.ok){
        state.textContent=t(response.status===503?'Server setup required':response.status===401?'Invalid key':'Sync unavailable');
        return;
      }
      const result=await response.json();
      if(action==='download'){
        if(!result || !Object.keys(result).length){state.textContent=t('No backup');return;}
        if(!confirm(t('Replace local workspace data with the server copy?'))){state.textContent='';return;}
        const replace=(data:Record<string,string>)=>{
          for(const key of Object.keys(localStorage).filter(synced))localStorage.removeItem(key);
          for(const [key,value] of Object.entries(data))if(synced(key))localStorage.setItem(key,value);
        };
        try{replace(result);}catch{replace(current);throw Error();}
        window.location.reload();
      }
      state.textContent=t('Changes saved');
    }catch{state.textContent=t('Sync unavailable');}
    finally{buttons.forEach(b=>b.disabled=false);}
  }
  actions.append(button(t('Upload backup'),()=>{if(confirm(t('Replace the server copy with this workspace?')))void run('upload');}),
    button(t('Restore backup'),()=>void run('download')),button(t('Publish Telegram alerts'),()=>void run('alerts')));
  panel.append(node('h3',t('Device sync')+' · Telegram'),node('small',t('Backup includes notes and skills. PDF files stay on this device.')),token,actions,state);
}
