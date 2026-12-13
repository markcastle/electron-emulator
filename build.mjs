import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Script } from 'node:vm';

const root = new URL('./', import.meta.url);
execFileSync(process.execPath, ['--test', 'test.mjs'], { cwd: root, stdio: 'inherit' });

const read = (name) => readFileSync(new URL('src/' + name, root), 'utf8');
const modules = ['cpu', 'hardware', 'tape', 'demo', 'prism', 'fast', 'catalogue', 'classics', 'games', 'extras', 'archive', 'disc', 'ui', 'library'];
const code = modules.map(name => read(name + '.js')).join('');
new Script("'use strict';\n" + code);
if (/<\/script\b/i.test(code)) throw Error('Unexpected closing script tag in source');

const dist = new URL('dist/', root);
mkdirSync(dist, { recursive: true });
writeFileSync(new URL('index.html', dist), read('page.html') + code + '</script></html>\n');
copyFileSync(new URL('src/_headers', root), new URL('_headers', dist));
console.log('Built dist/index.html and dist/_headers');
