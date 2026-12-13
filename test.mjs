import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['cpu', 'hardware', 'tape', 'demo', 'fast', 'catalogue', 'classics']
  .map(name => readFileSync(new URL('./src/' + name + '.js', import.meta.url), 'utf8')).join('\n');
const { CPU, Electron, Tape, demoRoms, makeTape, catalogue, listingLines } = runInNewContext(
  source + '\n;({ CPU, Electron, Tape, demoRoms, makeTape, catalogue, listingLines })',
  { TextDecoder, TextEncoder, Uint8Array, DataView }
);

test('6502 wraps unsigned arithmetic and sets carry and zero', () => {
  const ram = new Uint8Array(65536);
  const cpu = new CPU({ read: a => ram[a], write: (a,v) => { ram[a] = v; } });
  ram.set([0xa9, 255, 0x18, 0x69, 1, 0x85, 0x10]); // LDA, CLC, ADC, STA
  ram[0x10] = 100;
  for (let i = 0; i < 4; i++) cpu.step();
  assert.equal(ram[0x10], 0);
  assert.equal(cpu.p & 3, 3);
});

test('demo boots and responds to the Space key', () => {
  const { os, basic } = demoRoms();
  const machine = new Electron(os, basic);
  for (let i = 0; i < 32; i++) machine.frame();
  assert.equal(machine.mode, 2);
  assert.equal(machine.cpu.stop, false);
  const initial = machine.pal.slice();
  machine.key('Space', true);
  machine.frame();
  machine.frame();
  assert.notDeepEqual(machine.pal, initial);
  assert.equal(machine.reg[7] & 6, 2);
  machine.key('Space', false);
  machine.frame();
  assert.equal(machine.reg[7] & 6, 0);
});

test('UEF block splitting, rewind and invalid input', () => {
  const program = Uint8Array.from({length: 513}, (_, i) => i);
  const tape = new Tape(makeTape(program, 'TEST'), 'test.uef');
  const data = tape.seq.filter(s => s.type === 'bytes' && s.data[0] === 42);
  assert.equal(data.length, 3);
  const payload = data.flatMap(s => Array.from(s.data.slice(s.data.indexOf(0, 1) + 20, -2)));
  assert.deepEqual(Uint8Array.from(payload), program);
  tape.tick({status: 0});
  assert.ok(tape.pos > 0);
  tape.rewind();
  assert.equal(tape.pos, 0);
  assert.throws(() => new Tape(new Uint8Array(10), 'empty.uef'));
});

test('BASIC listings are numbered and HTML is rejected', () => {
  const encode = s => new TextEncoder().encode(s);
  assert.deepEqual(Array.from(listingLines(encode('PRINT 2\nEND'))), ['10 PRINT 2', '20 END', 'CLS:RUN']);
  assert.throws(() => listingLines(encode('<html>')));
});

test('library entries have unique names and a valid loading method', () => {
  assert.equal(new Set(catalogue.map(item => item.title)).size, catalogue.length);
  for (const item of catalogue) {
    assert.equal([item.url, item.builtIn].filter(Boolean).length, 1, item.title);
    if (item.url) {
      assert.equal(new URL(item.url).protocol, 'https:');
      assert.match(item.hash, /^[a-f0-9]{64}$/);
    }
    if (item.builtIn) new Tape(Buffer.from(item.builtIn, 'base64'), item.file);
  }
});

test('Electron classics launch online and prefer an attached tape when present', async () => {
  const library = readFileSync(new URL('./src/library.js', import.meta.url), 'utf8');
  const store = new Map(), calls = [], controls = {};
  const $ = id => controls[id] ??= {
    children: [], checked: true, open: true, addEventListener() {}, querySelectorAll: () => [],
    classList: { toggle() {} }, close() { this.open = false; }
  };
  const tape = makeTape(Uint8Array.of(13, 0, 10, 4, 13, 255), 'TEST');
  const digest = Buffer.from(await crypto.subtle.digest('SHA-256', tape)).toString('hex');
  const session = runInNewContext(source + '\n' + library +
    '\n;({ catalogue, loadProgram, storePersonal, sessionTapes, pending: () => waiting })', {
      $, Blob, crypto, atob, btoa, URL, Uint8Array, DataView, TextDecoder, TextEncoder,
      setTimeout, clearTimeout, AbortController, demo: true, waiting: null, show() {},
      hex: b => Buffer.from(b).toString('hex'),
      localStorage: { getItem: k => store.get(k), setItem: (k,v) => store.set(k,v), removeItem: k => store.delete(k) },
      fetch: async url => { calls.push(url.href); return new Response(tape); }
    });
  for (const [title, slot] of [['Chuckie Egg','chuckie-egg'], ['Repton','repton']]) {
    const original = session.catalogue.find(i => i.title === title);
    assert.equal(original.slot, slot);
    assert.match(original.url, /\/electron\/uefarchive\/.+_E\.zip$/);
    store.clear();
    $('library').open = true;
    // Mock downloads return our synthetic tape. Reject it against the real hash.
    await session.loadProgram(original);
    assert.equal(calls.pop(), original.url);
    assert.equal($('library').open, true);
    assert.match($('libMsg').textContent, /published file changed/);
    assert.equal(store.size, 0);
    const item = { ...original, hash: digest };
    await session.loadProgram(item);
    assert.equal(calls.pop(), item.url);
    assert.equal($('library').open, false, $('libMsg').textContent);
    assert.equal(session.pending().command, 'CHAIN""');
    assert.match($('waiting').textContent, new RegExp(title));
    session.storePersonal(item, tape, '*RUN', true);
    session.sessionTapes.clear();
    store.delete('electron.download.v1.' + digest);
    $('library').open = true;
    await session.loadProgram(item);
    assert.equal(calls.length, 0);
    assert.equal(session.pending().command, '*RUN');
    assert.equal($('library').open, false, $('libMsg').textContent);
  }
});
