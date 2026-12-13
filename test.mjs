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
    assert.equal([item.url, item.builtIn, item.slot].filter(Boolean).length, 1, item.title);
    if (item.url) {
      assert.equal(new URL(item.url).protocol, 'https:');
      assert.match(item.hash, /^[a-f0-9]{64}$/);
    }
    if (item.builtIn) new Tape(Buffer.from(item.builtIn, 'base64'), item.file);
  }
});
