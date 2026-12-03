import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildWaypointGraph, createWaypointNav } from '../../src/diorama/actors/waypoints.ts';
import { createStraightNav } from '../../src/diorama/actors/crowd.ts';
import type { SpotsFile } from '../../src/diorama/loaders.ts';

const spots = JSON.parse(readFileSync('public/models/spots.json', 'utf8')) as SpotsFile;
const graph = buildWaypointGraph(spots);

test('the waypoint graph comes from the shipped spots.json and every waypoint is reachable from every other', () => {
  assert.ok(graph.names.length >= 10);
  const first = graph.names[0];
  for (const n of graph.names) assert.ok(graph.route(first, n), `${first} reaches ${n}`);
});

test('links are undirected and point at real waypoints', () => {
  for (const [a, list] of graph.links) {
    for (const b of list) {
      assert.ok(graph.links.has(b), `${a} links to unknown ${b}`);
      assert.ok(graph.links.get(b)!.includes(a), `${b} does not link back to ${a}`);
    }
  }
});

test('the stove to a dining seat goes through the kitchen gate, not through the wall', () => {
  const stove = spots.spots['SPOT_stove'].pos;
  const seat = spots.spots['SEAT_T9_1'].pos;
  const line = graph.polyline({ x: stove[0], z: stove[2] }, { x: seat[0], z: seat[2] });
  const gate = spots.spots['SPOT_way_gate'].pos;
  assert.ok(line.some((p) => Math.hypot(p.x - gate[0], p.z - gate[2]) < 0.01), 'passes the gate');
  assert.deepEqual(line[line.length - 1], { x: seat[0], z: seat[2] });
});

test('routes are deterministic: the same query gives the same names', () => {
  const a = graph.route('SPOT_way_back', 'SPOT_way_door_out');
  const b = buildWaypointGraph(spots).route('SPOT_way_back', 'SPOT_way_door_out');
  assert.deepEqual(a, b);
  assert.ok(a && a.includes('SPOT_way_door_in'));
});

test('indoor means behind the door pair, the patio and the street are outdoors', () => {
  const seat = spots.spots['SEAT_T9_1'].pos;
  const patio = spots.spots['SEAT_T1_1'].pos;
  assert.equal(graph.isIndoor(seat[0], seat[2]), true);
  assert.equal(graph.isIndoor(patio[0], patio[2]), false);
});

test('the waypoint nav walks an agent from the stove to the cashier along the graph', () => {
  const nav = createWaypointNav(createStraightNav(), graph);
  const from = spots.spots['SPOT_stove'].pos;
  const to = spots.spots['SPOT_counter_staff'].pos;
  const agent = nav.addAgent(from[0], from[1], from[2], 3.2);
  agent.moveTo(to[0], to[2]);
  const seen: Array<[number, number]> = [];
  for (let i = 0; i < 4000 && !agent.arrived(0.3); i++) {
    nav.update(0.05);
    seen.push([agent.x, agent.z]);
  }
  assert.ok(agent.arrived(0.3));
  const via = spots.spots['SPOT_way_cashier'].pos;
  assert.ok(seen.some(([x, z]) => Math.hypot(x - via[0], z - via[2]) < 0.6), 'came by the cashier waypoint');
});

test('the guest fallback only routes through the door for indoor moves', () => {
  const nav = createWaypointNav(createStraightNav(), graph, { indoorOnly: true });
  const a = spots.spots['SEAT_T1_1'].pos;
  const b = spots.spots['SPOT_patio'].pos;
  const out = nav.addAgent(a[0], a[1], a[2], 2);
  out.moveTo(b[0], b[2]);
  for (let i = 0; i < 100; i++) nav.update(0.1);
  // straight line: the agent never passes the door pair
  assert.ok(out.z > -1.4);
});
