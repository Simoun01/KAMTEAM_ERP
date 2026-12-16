// Vercel build, after "vite build": puts only the pages, scripts, styles and pictures of the ERP into online/.
// PHP source, SQL, guides, tools and sample numbers never become public files.
import fs from 'node:fs';
import path from 'node:path';

const out = 'online';
const folders = ['auth', 'ceo', 'cfo', 'cgo', 'chro', 'coo', 'cto', 'partner', 'portal', 'shared'];
const keep = new Set(['.html', '.js', '.css', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.woff2', '.mp4', '.vtt']);
const skip = new Set(['api', 'data', 'sql', 'docs', 'tools', 'aistudio', 'src', 'node_modules']);
let count = 0;

function copy(from, to) {
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name);
    const b = path.join(to, e.name);
    if (e.isDirectory()) {
      if (!skip.has(e.name)) copy(a, b);
    } else if (e.isFile() && keep.has(path.extname(e.name).toLowerCase())) {
      fs.mkdirSync(to, { recursive: true });
      fs.copyFileSync(a, b);
      count++;
    }
  }
}

fs.rmSync(out, { recursive: true, force: true });
for (const f of folders) copy(path.join('erp', f), path.join(out, 'erp', f));
// Browsers and link previews also ask for /favicon.ico at the root of the site.
fs.copyFileSync(path.join('erp', 'shared', 'brand', 'favicon.ico'), path.join(out, 'favicon.ico'));
for (const f of folders.filter((x) => x !== 'shared')) {
  if (!fs.existsSync(path.join(out, 'erp', f, 'index.html'))) throw new Error(`erp/${f}/index.html is missing`);
}
console.log(`ONLINE // ${count} files in ${out}/`);
