// M19: the stepper model of the bench (v6 3.6): trays per step, the suggested step, phiếu chips, WCAG contrast of the chip colours,
// and the 3D layer instances (v6 3.7: at most 12 in one InstancedMesh).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { banhMiContent } from '../../src/content/index.ts';
import { BENCH_COLOURS, contrastRatio, drawnLayers, nextWrongTray, phieuChips, stepTrays, suggestedStep, trayOn, trayValue } from '../../src/components/Simulator/Roles/benchModel.ts';
import { defaultSpec } from '../../src/sim/banhmi.ts';
import { MAX_INSTANCES, boardPlacement } from '../../src/diorama/actors/banhMiLayers.ts';

describe('the bench stepper', () => {
  it('step 2 has pâté and butter, 3 the five fillings and the egg, 4 the veg, 5 three chili trays, 6 the soy', () => {
    assert.deepEqual(stepTrays(2, banhMiContent).map((t) => t.id), ['pate', 'mayo']);
    assert.equal(stepTrays(3, banhMiContent).length, 6);
    assert.deepEqual(stepTrays(4, banhMiContent).map((t) => t.id), ['cucumber', 'pickles', 'herbs']);
    assert.deepEqual(stepTrays(5, banhMiContent).map((t) => t.id), ['chili:0', 'chili:1', 'chili:2']);
    assert.deepEqual(stepTrays(6, banhMiContent).map((t) => t.id), ['soy']);
    assert.deepEqual([...stepTrays(1, banhMiContent), ...stepTrays(7, banhMiContent)], []);
  });
  it('the vegan filling hides pâté and egg', () => {
    assert.deepEqual(stepTrays(2, banhMiContent, 'chay').map((t) => t.id), ['mayo']);
    assert.ok(!stepTrays(3, banhMiContent, 'chay').some((t) => t.part === 'egg'));
  });
  it('the suggested step is the first with an undecided part, then the wrap step', () => {
    assert.equal(suggestedStep({}, banhMiContent), 2);
    assert.equal(suggestedStep({ pate: false, mayo: true }, banhMiContent), 3);
    const all = { pate: false, mayo: true, filling: 'ga_xe', egg: false, cucumber: true, pickles: true, herbs: true, chili: 1, soy: true } as const;
    assert.equal(suggestedStep(all, banhMiContent), 7);
  });
  it('a bool tray flips, a filling tray sets', () => {
    const [pate] = stepTrays(2, banhMiContent);
    assert.equal(trayValue(pate, {}), true);
    assert.equal(trayValue(pate, { pate: true }), false);
    assert.equal(trayOn(pate, { pate: true }), true);
    const fill = stepTrays(3, banhMiContent).find((t) => t.id === 'filling:ga_xe')!;
    assert.equal(trayValue(fill, {}), 'ga_xe');
    assert.equal(trayOn(fill, { filling: 'ga_xe' }), true);
    assert.equal(trayOn(fill, { filling: 'chay' }), false);
  });
  it('the next wrong tray follows the phiếu', () => {
    const want = { ...defaultSpec('thit_nuong', banhMiContent), pate: true };
    const first = nextWrongTray(want, {}, banhMiContent);
    assert.equal(first?.id, 'pate');
    assert.equal(nextWrongTray(want, { pate: true, mayo: true, filling: 'thit_nuong', egg: false, cucumber: true, pickles: true, herbs: true, chili: 1, soy: true }, banhMiContent), null);
  });
  it('phiếu chips: filling, loaf, then what differs from the dish', () => {
    const want = { ...defaultSpec('thit_nuong', banhMiContent), bread: 'big' as const, pate: true, chili: 2 as const };
    const vi = phieuChips(want, 'vi', banhMiContent);
    assert.equal(vi[0], 'Thịt nướng than');
    assert.equal(vi[1], 'Ổ lớn');
    assert.ok(vi.length >= 4);
    assert.ok(!vi.join(' ').toLowerCase().includes('bánh lớn'));
    assert.equal(phieuChips(want, 'en', banhMiContent)[1], 'Large loaf');
  });
  it('layers stack in canonical order and fit the 12 instances', () => {
    const all = { pate: true, mayo: true, filling: 'heo_quay', egg: true, cucumber: true, pickles: true, herbs: true, chili: 2, soy: true } as const;
    const layers = drawnLayers(all);
    assert.deepEqual(layers.map((l) => l.id), ['pate', 'mayo', 'filling', 'egg', 'cucumber', 'pickles', 'herbs', 'chili', 'soy']);
    assert.ok(layers.length + 2 <= MAX_INSTANCES);
  });
  it('the board placement lies on the counter next to the marker, never at the origin', () => {
    const p = boardPlacement({ pos: [-1.2, 0.12, -14.2], facing: [0, -1] });
    assert.ok(Math.abs(p.z - -15.25) < 0.01);
    assert.equal(p.y, 1.07);
  });
});

describe('bench colours reach WCAG AA', () => {
  const C = BENCH_COLOURS;
  it('lit and unlit tray text and the phiếu chip text', () => {
    assert.ok(contrastRatio(C.lit.fg, C.lit.bg) >= 7, 'lit text');
    assert.ok(contrastRatio(C.unlit.fg, C.unlit.bg) >= 7, 'unlit text');
    assert.ok(contrastRatio(C.want.fg, C.want.bg) >= 7, 'phiếu chip text');
  });
  it('borders and the lit ring are visible on the card (3:1 for UI components)', () => {
    assert.ok(contrastRatio(C.unlit.ring, C.card) >= 3, 'unlit border on the card');
    assert.ok(contrastRatio(C.lit.bg, C.card) >= 3, 'lit fill on the card');
    assert.ok(contrastRatio(C.lit.ring, C.lit.bg) >= 3, 'lit ring on the lit fill');
  });
  it('the wrap button text and the bench frame', () => {
    assert.ok(contrastRatio('#FFFFFF', '#B03A18') >= 4.5, 'wrap text');
    assert.ok(contrastRatio('#C24522', C.card) >= 3, 'frame on the card');
  });
});
