// Build the website into _site/. With --serve, also serve it on http://localhost:8080.
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { CONTENT, ROOT, load } from './lib.mjs';

const OUT = join(ROOT, '_site');
const { semesters, errors } = load();
if (errors.length) {
  console.error(errors.map((e) => `- ${e}`).join('\n'));
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
cpSync(join(ROOT, 'site'), OUT, { recursive: true });
cpSync(CONTENT, join(OUT, 'content'), { recursive: true });
const index = semesters.map(({ id, number, subjects }) => ({
  id,
  number,
  subjects: subjects
    .map(({ slug, info, modules }) => ({
      slug,
      ...info,
      modules: modules.map((m) => ({ number: m.number, title: m.data.title, count: m.data.questions.length })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name)),
}));
writeFileSync(join(OUT, 'content', 'index.json'), JSON.stringify(index));
console.log(`Built _site/ with ${index.reduce((n, s) => n + s.subjects.length, 0)} subject(s)`);

if (process.argv.includes('--serve')) {
  const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
  createServer((req, res) => {
    let path = join(OUT, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    try {
      if (statSync(path).isDirectory()) path = join(path, 'index.html');
      const body = readFileSync(path);
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end('Not found');
    }
  }).listen(8080, '127.0.0.1', () => console.log('Preview: http://localhost:8080'));
}
