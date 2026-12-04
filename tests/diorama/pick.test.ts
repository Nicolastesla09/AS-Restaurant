import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, OrthographicCamera } from 'three';
import { createPicker } from '../../src/diorama/pick.ts';
import { createPickProxies } from '../../src/diorama/actors/pickProxies.ts';

function setup() {
  const cam = new OrthographicCamera(-5, 5, 5, -5, 0.1, 50);
  cam.position.set(0, 10, 0);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  const sign = new Group();
  sign.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()));
  const ticket = new Group();
  const tm = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  tm.position.set(3, 0, 0);
  ticket.add(tm);
  ticket.updateMatrixWorld(true);
  sign.updateMatrixWorld(true);
  return { cam, sign, ticket };
}

test('BVH picking hits the mesh under the pointer and skips hidden props', () => {
  const { cam, sign, ticket } = setup();
  const picker = createPicker([{ id: 'sign', object: sign }, { id: 'ticket', object: ticket }]);
  assert.deepEqual(picker.pick(0, 0, cam), { kind: 'hotspot', id: 'sign' });
  assert.deepEqual(picker.pick(0.6, 0, cam), { kind: 'hotspot', id: 'ticket' });
  assert.equal(picker.pick(-0.8, 0.8, cam), null);
  ticket.visible = false;
  assert.equal(picker.pick(0.6, 0, cam), null);
  picker.dispose();
});

test('actor proxies: a person and a car are picked by ray, hidden owners are skipped, the nearest hit wins', () => {
  const { cam, sign } = setup();
  const proxies = createPickProxies();
  const person = new Group();
  const pp = proxies.person('anh');
  person.add(pp);
  person.position.set(-3, 0, 0);
  const carProxy = proxies.car('g7');
  carProxy.position.set(3, 0, 0);
  person.updateMatrixWorld(true);
  carProxy.updateMatrixWorld(true);
  // proxies are never drawn: no draw calls from picking
  assert.equal(pp.visible, false);
  assert.equal(carProxy.visible, false);
  const picker = createPicker([{ id: 'sign', object: sign }]);
  const list = [
    { id: 'anh', proxy: pp, owner: person },
    { id: 'g7', proxy: carProxy, owner: null },
  ];
  assert.deepEqual(picker.pick(-0.6, 0, cam, list), { kind: 'actor', id: 'anh' });
  assert.deepEqual(picker.pick(0.6, 0, cam, list), { kind: 'actor', id: 'g7' });
  assert.deepEqual(picker.pick(0, 0, cam, list), { kind: 'hotspot', id: 'sign' });
  assert.equal(picker.pick(-0.6, 0.9, cam, list), null);
  person.visible = false; // an actor that is hidden (offstage) cannot be tapped
  assert.equal(picker.pick(-0.6, 0, cam, list), null);
  picker.dispose();
  proxies.dispose();
});

test('a person proxy sits under a character that is above a hot spot: the nearer one to the camera wins', () => {
  const { cam, sign } = setup();
  const proxies = createPickProxies();
  const person = new Group();
  const pp = proxies.person('son');
  person.add(pp);
  person.position.set(0, 2, 0); // above the sign, closer to the camera at y = 10
  person.updateMatrixWorld(true);
  const picker = createPicker([{ id: 'sign', object: sign }]);
  assert.deepEqual(picker.pick(0, 0, cam, [{ id: 'son', proxy: pp, owner: person }]), { kind: 'actor', id: 'son' });
  picker.dispose();
  proxies.dispose();
});
