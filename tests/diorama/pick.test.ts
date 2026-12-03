import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, OrthographicCamera } from 'three';
import { createPicker } from '../../src/diorama/pick.ts';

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
  assert.equal(picker.pick(0, 0, cam), 'sign');
  assert.equal(picker.pick(0.6, 0, cam), 'ticket');
  assert.equal(picker.pick(-0.8, 0.8, cam), null);
  ticket.visible = false;
  assert.equal(picker.pick(0.6, 0, cam), null);
  picker.dispose();
});
