export const themePresets = [
  {id:'f1-broadcast',name:'F1 Broadcast',description:'Broadcast panels and timing-strip details.'},
  {id:'carbon-minimal',name:'Carbon Minimal',description:'Quiet graphite surfaces and restrained accents.'},
  {id:'starting-grid',name:'Starting Grid',description:'Light race-day boards with clear lane markers.'},
  {id:'pit-wall',name:'Pit Wall',description:'Dense engineering console with telemetry-like labels.'},
  {id:'race-control',name:'Race Control',description:'Dark control panels with a strong team-color rail.'},
  {id:'motorsport-editorial',name:'Motorsport Editorial',description:'Editorial title hierarchy and magazine spacing.'},
  {id:'team-livery',name:'Team Livery',description:'Employer color headers with compact job details.'},
  {id:'engineering-terminal',name:'Engineering Terminal',description:'Monospaced technical labels and terminal framing.'},
  {id:'titanium',name:'Titanium',description:'Cool industrial surfaces and precise typography.'},
  {id:'grand-prix',name:'Grand Prix',description:'Sporting geometry and clipped color blocks.'},
  {id:'global-grid',name:'Global Grid',description:'Warm off-white board, graphite cards, and a solid team-color action bar.'},
] as const;

export type CardPreset = typeof themePresets[number]['id'];
export type ThemeMode = 'light'|'dark'|'system';
export type Density = 'compact'|'comfortable'|'spacious';
export interface CustomizationSettings {
  version:1; theme:ThemeMode; preset:CardPreset; columns:1|2|3|4; pageSize:6|9|12|18|24|36; radius:number;
  cardScale:number; textScale:number; density:Density; brandColors:boolean; animations:boolean;
  logos:boolean; skills:boolean; salary:boolean; date:boolean;
}
