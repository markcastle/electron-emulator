import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['cpu', 'hardware', 'tape', 'demo', 'prism', 'fast', 'catalogue', 'classics', 'games', 'extras', 'archive', 'disc']
  .map(name => readFileSync(new URL('./src/' + name + '.js', import.meta.url), 'utf8')).join('\n');
const { CPU, Electron, Tape, demoRoms, prismRoms, makeTape, catalogue, listingLines } = runInNewContext(
  source + '\n;({ CPU, Electron, Tape, demoRoms, prismRoms, makeTape, catalogue, listingLines })',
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

const archive = runInNewContext(source +
  '\n;({ sthGames, sthExtras, libraryMatches, gameDisc, mountDisc, indexTape, cueProgram, quickTape })',
  { TextDecoder, TextEncoder, Uint8Array, DataView });

test('every game ZIP and member is represented once in Archive', () => {
  const items = archive.libraryMatches('Archive', '').flatMap(result => result.options);
  assert.equal(archive.sthGames.length, 656);
  assert.equal(archive.sthGames.reduce((n, row) => n + (row[4]?.length || 1), 0), 741);
  const paths = new Set();
  for (const [,, path, hash, members] of [...archive.sthGames, ...archive.sthExtras]) {
    assert.ok(!paths.has(path));
    paths.add(path);
    assert.match(hash, /^[a-f0-9]{64}$/);
    const releases = items.filter(item => item.hash === hash &&
      decodeURI(item.url) === 'https://bbc.xania.org/archive/sth/electron/' + path);
    assert.equal(releases.length, members?.length || 1, path);
    for (const [name] of members || []) assert.ok(releases.some(item => item.member === name));
  }
  assert.equal(new Set(items.map(item => item.url)).size, paths.size);
  assert.equal(items.filter(i => i.medium === 'DFS').length, 117);
  assert.equal(items.filter(i => i.medium === 'ADFS').length, 20);
});

test('archive search, media selection and nonstandard startup commands', () => {
  const matches = (query, filter) => archive.libraryMatches('Archive', query, filter).flatMap(i => i.options);
  assert.equal(matches('Manic Mole')[0].member, 'TD1-ManicMole_BE.uef');
  assert.equal(matches('football manager')[0].command, '*RUN');
  assert.equal(matches('Stryker’s Run', 'DFS')[0].medium, 'DFS');
  assert.equal(matches('Lazer Chess', 'ADFS').length, 1);
  assert.equal(matches('Chuckie Egg', 'UEF')[0].slot, 'chuckie-egg');
  assert.equal(matches('unknown-program-foo').length, 0);
});

test('cueing a second program keeps its leader and resets the cassette clock', () => {
  const sample = Uint8Array.of(13,0,10,4,13,255);
  const bytes = new Uint8Array([...makeTape(sample, 'ONE'), ...makeTape(sample, 'TWO').slice(12)]);
  const t = archive.quickTape(new Tape(bytes, 'multi.uef'), 1);
  archive.indexTape(t);
  assert.equal(t.parts[1].label, 'TWO');
  archive.cueProgram(t, t.parts[1]);
  assert.equal(t.seq[t.index].type, 'tone');
  assert.ok(t.pos > 0 && t.pos < t.duration);
  t.rewind();
  assert.equal(t.pos, 0);
});

test('boot a synthetic DFS disc, read its file through OSFILE and reject a bad extent', () => {
  const bytes = Buffer.alloc(1024);
  bytes[261] = 16;
  bytes[262] = 48;
  for (const [i, name, data] of [[8, '!BOOT', 'CHAIN"DEMO"\r'], [16, 'DEMO', 'HELLO']]) {
    bytes.write(name.padEnd(7) + '$', i);
    bytes[i+260] = data.length;
    bytes[i+263] = i/8+1;
    bytes.write(data, (i/8+1)*256);
  }
  const disc = archive.gameDisc(bytes, 'sample.ssd');
  assert.equal(disc.commands[0], 'CHAIN"DEMO"');
  const {os,basic} = demoRoms();
  const e = new Electron(os,basic);
  archive.mountDisc(e,disc);
  e.ram.set([0,5,0,6], 0x400);
  e.ram.set(Buffer.from('demo\r'), 0x500);
  Object.assign(e.cpu, {pc:0xffdd, x:0, y:4, a:255});
  e.cpu.step();
  assert.equal(Buffer.from(e.ram.slice(0x600,0x605)).toString(), 'HELLO');
  bytes[16+263] = 8;
  assert.throws(() => archive.gameDisc(bytes, 'bad.ssd'));
});

test('PRISM boots in Mode 2 and the caption begins with a bitmap A', () => {
  const {os,basic} = prismRoms();
  assert.equal(os.length,16384);
  assert.equal(basic.length,16384);
  const e = new Electron(os,basic);
  for (let n=0;n<28;n++) e.frame();
  assert.equal(e.mode,2);
  const glyph = Array.from({length:7},(_,y) =>
    Array.from({length:5},(_,x) =>
      e.pixels[(231+y*2)*640+(19+x)*4] === 0xffffffff ? '#' : '.').join(''));
  assert.deepEqual(glyph,['.###.','#...#','#...#','#####','#...#','#...#','#...#']);
});

test('PRISM plays seven moving scenes, changes pitch and wraps on Space', () => {
  const {os,basic} = prismRoms();
  const e = new Electron(os,basic), notes = new Set();
  for (let scene=0;scene<7;scene++) {
    for (let n=0;n<36;n++) {
      e.frame();
      if ((e.reg[7]&6)===2) notes.add(e.reg[6]);
    }
    assert.equal(e.ram[2],scene);
    assert.equal(e.ram[5],0);
    assert.equal(e.mode,2);
    assert.ok(e.pixels.some(c=>c!==0xff000000));
    const old = e.pixels.slice();
    for (let n=0;n<13;n++) e.frame();
    assert.ok(old.some((c,i)=>c!==e.pixels[i]),'Motion in scene '+scene);
    e.key('Space',true);
    for(let n=0;n<8;n++) e.frame();
    e.key('Space',false);
    assert.equal(e.cpu.stop,false);
  }
  assert.equal(e.ram[2],0);
  assert.ok(notes.size>10);
  e.cpu.reset();
  for(let n=0;n<30;n++) e.frame();
  assert.equal(e.ram[2],0);
  assert.equal(e.ram[5],0);
});
