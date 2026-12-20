import test from 'node:test';
import assert from 'node:assert/strict';
// The browser build emits these modules before Node runs the tests.
// @ts-expect-error generated browser module has no declaration file
import {themePresets} from '../dist/frontend/themes/registry.js';
// @ts-expect-error generated browser module has no declaration file
import {defaultSettings} from '../dist/frontend/customization/defaults.js';
// @ts-expect-error generated browser module has no declaration file
import {parseSettings,validateSettings} from '../dist/frontend/customization/validation.js';

test('registers eleven unique card presets',()=>{
  assert.equal(themePresets.length,11);
  assert.equal(new Set(themePresets.map((item: {id: string})=>item.id)).size,11);
});

test('accepts and clamps a valid versioned appearance configuration',()=>{
  const result=validateSettings({...defaultSettings,columns:4,radius:80,cardScale:2,textScale:.5});
  assert.ok(result);
  assert.equal(result.columns,4);
  assert.equal(result.pageSize,12);
  assert.equal(result.radius,32);
  assert.equal(result.cardScale,1.15);
  assert.equal(result.textScale,.85);
});

test('supports persisted page-size choices and defaults older settings to twelve',()=>{
  assert.equal(validateSettings({...defaultSettings,pageSize:24})?.pageSize,24);
  const {pageSize:_oldPageSize,...oldSettings}=defaultSettings;
  assert.equal(validateSettings(oldSettings)?.pageSize,12);
  assert.equal(validateSettings({...defaultSettings,pageSize:13}),null);
});

test('rejects unknown versions, presets, and executable fields',()=>{
  assert.equal(parseSettings(JSON.stringify({...defaultSettings,version:2})),null);
  assert.equal(parseSettings(JSON.stringify({...defaultSettings,preset:'https://example.test/theme.js'})),null);
  assert.equal(parseSettings(JSON.stringify({...defaultSettings,script:'alert(1)'})),null);
});

test('legacy date visibility does not invalidate other appearance preferences',()=>{
  const settings=validateSettings({...defaultSettings,date:true,columns:2});
  assert.equal(settings.columns,2);
  assert.equal('date' in settings,false);
});
