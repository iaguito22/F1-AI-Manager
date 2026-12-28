// Genera el index de Pages desde el mismo commit que se publica.
// Cada modulo y hoja de estilo cambia de URL solo si cambia su contenido.
import { execFileSync } from 'node:child_process';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
let html = git('show', 'HEAD:index.html');
const entries = [];
for (const line of git('ls-tree', '-r', 'HEAD', 'js').trim().split('\n')) {
  const [, hash, path] = line.match(/blob (\w+)\t(.+)/);
  const url = path + '?v=' + hash.slice(0, 12);
  if (path.endsWith('.css') || path === 'js/main.js') {
    html = html.replace('"' + path + '"', '"' + url + '"');
  } else if (path.endsWith('.js')) {
    entries.push('  "./' + path + '": "./' + url + '",');
  }
}
if (!html.includes('"imports": {')) throw Error('Missing import map');
process.stdout.write(html.replace('"imports": {', '"imports": {\n' + entries.join('\n')));
