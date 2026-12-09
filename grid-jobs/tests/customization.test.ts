import test from 'node:test';
import assert from 'node:assert/strict';
// The browser build emits these modules before Node runs the tests.
// @ts-expect-error generated browser module has no declaration file
import {themePresets} from '../dist/themes/registry.js';
// @ts-expect-error generated browser module has no declaration file
import {defaultSettings} from '../dist/customization/defaults.js';
// @ts-expect-error generated browser module has no declaration file
import {parseSettings,validateSettings} from '../dist/customization/validation.js';

test('registers ten unique card presets',()=>{
  assert.equal(themePresets.length,10);
  assert.equal(new Set(themePresets.map((item: {id: string})=>item.id)).size,10);
});

test('accepts and clamps a valid versioned appearance configuration',()=>{
  const result=validateSettings({...defaultSettings,columns:4,radius:80,cardScale:2,textScale:.5});
  assert.ok(result);
  assert.equal(result.columns,4);
  assert.equal(result.radius,32);
  assert.equal(result.cardScale,1.15);
  assert.equal(result.textScale,.85);
});

test('rejects unknown versions, presets, and executable fields',()=>{
  assert.equal(parseSettings(JSON.stringify({...defaultSettings,version:2})),null);
  assert.equal(parseSettings(JSON.stringify({...defaultSettings,preset:'https://example.test/theme.js'})),null);
  assert.equal(parseSettings(JSON.stringify({...defaultSettings,script:'alert(1)'})),null);
});
