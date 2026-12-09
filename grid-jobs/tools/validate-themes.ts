import {readFile} from 'node:fs/promises';
import {themePresets} from '../themes/registry.ts';

const css=await readFile(new URL('../style.css',import.meta.url),'utf8');
const ids=new Set<string>();
const errors:string[]=[];
for(const preset of themePresets){
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(preset.id))errors.push(`Invalid preset id: ${preset.id}`);
  if(ids.has(preset.id))errors.push(`Duplicate preset id: ${preset.id}`);
  ids.add(preset.id);
  if(!preset.name.trim()||!preset.description.trim())errors.push(`Missing name or description: ${preset.id}`);
  if(preset.id!=='f1-broadcast'&&!css.includes(`data-card-style="${preset.id}"`))errors.push(`Missing card style CSS: ${preset.id}`);
}
if(themePresets.length!==10)errors.push(`Expected 10 built-in presets, found ${themePresets.length}`);
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
else console.log(`Validated ${themePresets.length} GRIDJOBS card presets.`);
