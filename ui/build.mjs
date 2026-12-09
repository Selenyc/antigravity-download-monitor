import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const bundle = await build({
  absWorkingDir: fileURLToPath(new URL('./', import.meta.url)),
  entryPoints: ['app.mjs', 'app.css'],
  bundle: true, platform: 'browser', format: 'iife', target: 'es2022',
  minify: true, write: false, outdir: 'build', metafile: true,
  legalComments: 'inline',
});
if (Object.values(bundle.metafile.outputs).some(output => output.imports.length)) {
  throw new Error('界面包含外部依赖，无法打包为单文件。');
}
const script = bundle.outputFiles.find(file => file.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
const style = bundle.outputFiles.find(file => file.path.endsWith('.css')).text;
const template = await readFile(new URL('./app.html', import.meta.url), 'utf8');
const html = template.replace('/* INLINE_CSS */', () => style).replace('/* INLINE_JS */', () => script);
const output = new URL('../dist/app.html', import.meta.url);
await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
await writeFile(output, html);
console.log(`dist/app.html ${Buffer.byteLength(html)} bytes (inline JavaScript + CSS)`);
