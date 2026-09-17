import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const declarations = app.slice(app.indexOf('  let mapScale ='), app.indexOf('  const mapCameraStates ='));
const handlers = app.slice(app.indexOf('  function paintWorldMapCamera('), app.indexOf('  function suppressDraggedMapClick('));

function harness(mode = 'world') {
  const frames = new Map();
  const properties = new Map();
  const captures = new Set();
  const classes = new Set();
  const saved = [];
  let nextId = 0;
  let time = 0;
  let styleWrites = 0;
  const markerImage = { style: {} };
  const marker = { style: {}, querySelector: () => markerImage };
  const label = { style: {} };
  const node = (region, x, y) => ({
    style: { getPropertyValue: key => key === '--x' ? x + '%' : y + '%' },
    classList: { contains: name => region && name === 'map-region-tile' },
    querySelector: name => name === 'i' ? marker : label
  });
  const region = node(true, 50, 50);
  const location = node(false, 50, 50);
  const offscreen = node(false, 1000, 1000);
  const canvas = {
    dataset: {},
    querySelectorAll: () => [region, location, offscreen],
    style: {
      getPropertyValue: () => '200px',
      setProperty(key, value) { properties.set(key, value); styleWrites += 1; }
    }
  };
  const viewport = {
    clientWidth: 1000, clientHeight: 600, clientLeft: 1, clientTop: 1,
    getBoundingClientRect: () => ({ left: 20, top: 40 }),
    classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
    setPointerCapture: id => captures.add(id),
    hasPointerCapture: id => captures.has(id),
    releasePointerCapture: id => captures.delete(id)
  };
  const context = vm.createContext({
    mapCanvas: canvas, mapViewport: viewport, activeMapMode: mode,
    updateWorldRegionActivity() {},
    positionMapSelection() {},
    window: {
      requestAnimationFrame(callback) { frames.set(++nextId, callback); return nextId; },
      setTimeout(callback) { callback(); }
    },
    saveMapCamera() { saved.push(vm.runInContext('({ scale: mapScale, panX: mapPanX, panY: mapPanY })', context)); }
  });
  vm.runInContext(declarations + handlers, context);
  const run = code => vm.runInContext(code, context);
  const frame = () => {
    time += 1000 / 60;
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach(callback => callback(time));
  };
  const settle = () => {
    let count = 0;
    while (frames.size && count++ < 100) frame();
    assert.equal(frames.size, 0, 'camera animation must terminate');
  };
  const event = (values = {}) => ({
    button: 1, pointerId: 7, clientX: 800, clientY: 210,
    deltaY: -100, deltaMode: 0, target: { closest: () => null },
    prevented: false, preventDefault() { this.prevented = true; }, ...values
  });
  const send = (name, values) => { const e = event(values); context[name](e); return e; };
  run('updateMapTransform()');
  settle();
  return { context, run, frame, settle, send, frames, properties, captures, classes, saved,
    canvas, region, location, offscreen, marker, markerImage,
    writes: () => styleWrites,
    painted: () => run('paintedMapCamera'),
    target: () => run('({ scale: mapScale, panX: mapPanX, panY: mapPanY })')
  };
}

function assertAnchor(camera, worldPoint, pointer = { x: 279, y: -131 }) {
  assert.ok(Math.abs(worldPoint.x * camera.scale + camera.panX - pointer.x) < 1e-7);
  assert.ok(Math.abs(worldPoint.y * camera.scale + camera.panY - pointer.y) < 1e-7);
}

test('world drag uses middle button, captures immediately and coalesces pan without marker restyles', () => {
  const h = harness();
  h.send('beginMapDrag', { button: 2 });
  h.send('moveMapDrag', { clientX: 850 });
  assert.equal(h.run('mapDrag'), null);
  assert.equal(h.target().panX, 0);
  assert.equal(h.send('beginMapDrag').prevented, true);
  assert.ok(h.captures.has(7));
  const writes = h.writes();
  for (let x = 801; x <= 900; x += 1) h.send('moveMapDrag', { clientX: x });
  assert.equal(h.frames.size, 1);
  h.frame();
  assert.equal(h.painted().panX, 100);
  assert.equal(h.writes(), writes, 'pan must not invalidate inherited marker styles');
  h.send('endMapDrag');
  assert.equal(h.saved.at(-1).panX, 100);
  assert.equal(h.captures.size, 0);
  assert.equal(h.classes.size, 0);
});

test('local map retains left-button drag and world controls do not start dragging', () => {
  const local = harness('location');
  local.send('beginMapDrag');
  assert.equal(local.run('mapDrag'), null);
  local.send('beginMapDrag', { button: 0 });
  local.send('moveMapDrag', { clientX: 900 });
  local.settle();
  assert.equal(local.painted().panX, 100);
  const world = harness();
  world.send('beginMapDrag', { target: { closest: () => ({}) } });
  assert.equal(world.run('mapDrag'), null);
});

test('wheel keeps the off-center pointer anchored at every rendered frame and zoom limit', () => {
  const h = harness();
  h.run('mapPanX = 90; mapPanY = -40; updateMapTransform()');
  h.settle();
  const worldPoint = { x: 189, y: -91 };
  for (const deltaY of [-100, -10000, -10000, -10000, 10000, 10000, 10000, 10000, 10000, 10000]) {
    h.send('handleMapWheel', { deltaY });
    assertAnchor(h.target(), worldPoint);
    while (h.frames.size) {
      h.frame();
      assertAnchor(h.painted(), worldPoint);
    }
  }
  assert.equal(h.target().scale, .55);
  const before = h.painted();
  h.send('handleMapWheel', { deltaY: 100 });
  assert.equal(h.frames.size, 0);
  assert.deepEqual(h.painted(), before);
});

test('wheel honors delta magnitude and units, preserves fractional input, and batches bursts', () => {
  const pixels = harness();
  const lines = harness();
  pixels.send('handleMapWheel', { deltaY: -160 });
  lines.send('handleMapWheel', { deltaY: -10, deltaMode: 1 });
  assert.equal(pixels.target().scale, lines.target().scale);
  const fine = harness();
  fine.send('handleMapWheel', { deltaY: -.1 });
  assert.ok(fine.target().scale > 1 && fine.target().scale < 1.001);
  const unchanged = fine.target().scale;
  fine.send('handleMapWheel', { deltaY: 0 });
  assert.equal(fine.target().scale, unchanged);
  for (let i = 0; i < 20; i += 1) fine.send('handleMapWheel', { deltaY: -1 });
  assert.equal(fine.frames.size, 1);
  fine.settle();
  assert.equal(fine.painted().scale, fine.target().scale);
});

test('drag interrupts wheel easing at the visible camera and cancel persists the final position', () => {
  const h = harness();
  h.send('handleMapWheel', { deltaY: -240 });
  h.frame();
  const visible = { ...h.painted() };
  assert.ok(visible.scale < h.target().scale);
  h.send('beginMapDrag');
  h.send('moveMapDrag', { pointerId: 99, clientX: 950 });
  assert.equal(h.target().panX, visible.panX);
  h.send('moveMapDrag', { clientX: 825, clientY: 225 });
  h.send('handleMapWheel', { deltaY: -240 });
  h.settle();
  assert.equal(h.painted().scale, visible.scale);
  assert.equal(h.painted().panX, visible.panX + 25);
  assert.equal(h.painted().panY, visible.panY + 15);
  h.context.cancelMapDrag();
  assert.equal(h.captures.size, 0);
  assert.equal(h.classes.size, 0);
  assert.equal(h.run('mapDrag'), null);
  assert.equal(h.saved.at(-1).panX, visible.panX + 25);
});

test('marker size and image opacity evolve continuously in the same frame as the camera', () => {
  const h = harness();
  h.context.setMapScale(.55);
  h.settle();
  assert.match(h.marker.style.transform, /scale\(0\.25\)/);
  assert.equal(h.markerImage.style.opacity, 0);
  h.context.setMapScale(3.2);
  const samples = [];
  while (h.frames.size) {
    h.frame();
    samples.push({
      size: Number(h.marker.style.transform.match(/scale\(([^)]+)\)/)[1]) * 32,
      opacity: h.markerImage.style.opacity,
      scale: h.painted().scale
    });
  }
  assert.ok(samples.some(sample => sample.opacity > 0 && sample.opacity < 1));
  for (let i = 1; i < samples.length; i += 1) {
    assert.ok(samples[i].size >= samples[i - 1].size);
    assert.ok(samples[i].opacity >= samples[i - 1].opacity);
    assert.equal(h.canvas.style.transform, 'none');
  }
  assert.equal(samples.at(-1).size, 32);
  assert.equal(samples.at(-1).opacity, 1);
});

test('moving the pointer during wheel easing anchors the next zoom to the visible map', () => {
  const h = harness();
  h.send('handleMapWheel', { deltaY: -150 });
  h.frame();
  const visible = h.painted();
  const pointer = { x: -240, y: 160 };
  const worldPoint = {
    x: (pointer.x - visible.panX) / visible.scale,
    y: (pointer.y - visible.panY) / visible.scale
  };
  h.send('handleMapWheel', { clientX: 281, clientY: 501, deltaY: -100 });
  assertAnchor(h.target(), worldPoint, pointer);
  while (h.frames.size) {
    h.frame();
    assertAnchor(h.painted(), worldPoint, pointer);
  }
});

test('world projection culls offscreen work, keeps marker layout fixed and returns nodes after panning', () => {
  const h = harness();
  assert.equal(h.canvas.style.transform, 'none');
  assert.equal(h.offscreen.hidden, true);
  assert.equal(h.offscreen.style.left, undefined);
  assert.equal(h.location.style.width, undefined);
  h.context.setMapScale(2);
  h.settle();
  assert.equal(h.properties.size, 0, 'world zoom must not invalidate inherited custom properties');
  assert.equal(h.region.style.width, '400px');
  assert.equal(h.location.style.width, undefined, 'marker layout never resizes during zoom');
  h.context.paintWorldMapCamera({ scale: 1, panX: -9500, panY: -5700 });
  assert.equal(h.region.hidden, true);
  assert.equal(h.offscreen.hidden, false);
  assert.equal(h.offscreen.style.left, '500px');
  assert.equal(h.offscreen.style.top, '300px');
  h.context.paintWorldMapCamera({ scale: 1, panX: 0, panY: 0 });
  assert.equal(h.region.hidden, false);
  assert.equal(h.offscreen.hidden, true);
});

test('world left button preserves click slop and starts captured dragging beyond the threshold', () => {
  const h = harness();
  assert.equal(h.send('beginMapDrag', { button: 0 }).prevented, false);
  h.send('moveMapDrag', { clientX: 802 });
  assert.equal(h.run('mapDrag.moved'), false);
  assert.equal(h.captures.size, 0);
  assert.equal(h.target().panX, 0);
  h.send('endMapDrag', { button: 0 });
  assert.equal(h.run('suppressMapClick'), false);
  h.send('beginMapDrag', { button: 0 });
  h.send('moveMapDrag', { clientX: 850 });
  assert.equal(h.run('mapDrag.moved'), true);
  assert.ok(h.captures.has(7));
  h.settle();
  assert.equal(h.painted().panX, 50);
  h.send('endMapDrag', { button: 0 });
  assert.equal(h.captures.size, 0);
  assert.equal(h.saved.at(-1).panX, 50);
});
