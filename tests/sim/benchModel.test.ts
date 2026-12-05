import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { banhMiContent } from '../../src/content/index.ts';
import { benchLayers, nextValue } from '../../src/components/Simulator/Roles/benchModel.ts';
import { defaultOptions, toggleOption } from '../../src/components/Simulator/Roles/orderTrayModel.ts';

describe('order options and bench models (M19)', () => {
  it('lists the layers after the toast in bench order, without the bread', () => {
    const layers = benchLayers(banhMiContent);
    assert.deepEqual(layers.map((l) => l.part), ['pate', 'mayo', 'filling', 'egg', 'cucumber', 'pickles', 'herbs', 'chili', 'soy']);
  });
  it('cycles chili and flips bools', () => {
    const layers = benchLayers(banhMiContent);
    const chili = layers.find((l) => l.part === 'chili')!;
    assert.deepEqual([nextValue(chili, 0), nextValue(chili, 2)], [1, 0]);
    assert.equal(nextValue(layers[0], undefined), true);
    assert.equal(nextValue(layers[0], true), false);
  });
  it('toggles options and starts from the menu defaults', () => {
    const o = defaultOptions(banhMiContent, 'bm-bbq-pork');
    assert.equal(o.bread, 'regular');
    assert.equal(o.egg, false);
    assert.equal(toggleOption(o, 'bread').bread, 'big');
    assert.equal(toggleOption(toggleOption(o, 'chili'), 'chili').chili, (o.chili + 2) % 3);
  });
});
