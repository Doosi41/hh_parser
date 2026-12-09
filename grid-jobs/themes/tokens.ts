export interface ThemeTokens {
  surface:'dark'|'light'|'terminal'|'metal';
  titleTreatment:'display'|'editorial'|'technical'|'broadcast';
  colorPlacement:'footer'|'rail'|'header'|'outline'|'shape';
  geometry:'rounded'|'square'|'cut';
}

export const baseTokens:ThemeTokens={surface:'dark',titleTreatment:'broadcast',colorPlacement:'footer',geometry:'rounded'};
