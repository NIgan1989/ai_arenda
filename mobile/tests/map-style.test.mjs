import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPure} from './helpers/pure.mjs';

const {localizeStyle} = await loadPure('mobile/src/map-style.ts');

// The tester saw «Pavlodar / Павлодар» and «Ertis River» on the map (2026-11-29): name labels become one line in the app's language.
test('name labels of the map speak the language of the app, other labels stay', () => {
  const style = {version: 8, layers: [
    {id: 'place', type: 'symbol', layout: {'text-field': ['case', ['has', 'name:nonlatin'], ['concat', ['get', 'name:latin'], '\n', ['get', 'name:nonlatin']], ['coalesce', ['get', 'name_en'], ['get', 'name']]]}},
    {id: 'water', type: 'symbol', layout: {'text-field': '{name:latin}'}},
    {id: 'house', type: 'symbol', layout: {'text-field': ['get', 'housenumber']}},
    {id: 'shield', type: 'symbol', layout: {'text-field': ['get', 'ref']}},
    {id: 'roads', type: 'line', paint: {}},
  ]};
  const out = localizeStyle(style, 'ru');
  const ru = ['coalesce', ['get', 'name:ru'], ['get', 'name']];
  assert.deepEqual(out.layers[0].layout['text-field'], ru);
  assert.deepEqual(out.layers[1].layout['text-field'], ru);
  assert.deepEqual(out.layers[2].layout['text-field'], ['get', 'housenumber']);
  assert.deepEqual(out.layers[3].layout['text-field'], ['get', 'ref']);
  assert.equal(out.layers[4], style.layers[4]);
  assert.deepEqual(localizeStyle(style, 'kk').layers[0].layout['text-field'], ['coalesce', ['get', 'name:kk'], ['get', 'name']]);
});
