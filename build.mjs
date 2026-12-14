// 构建单文件版：把 css/js 内联进 dist/单文件 HTML
//
// 用法：
//   node build.mjs          重新构建（覆盖 dist 交付物）
//   node build.mjs --check  只校验 dist 交付物是否与源码同步，不写盘
//                           （退出码 0=同步，1=已过期）
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

// 用 fileURLToPath 解码，兼容中文/空格路径
const root = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');

const OUT_NAME = '微光同行-胶友护理台(单文件版).html';
const out = join(root, 'dist', OUT_NAME);

const scripts = [
  'core',
  'native',
  'brand',
  'clinical',
  'lab-parser',
  'data-guides',
  'data-presets',
  'charts',
  'ocr',
  'modules/today',
  'modules/records',
  'modules/pathway',
  'modules/treatments',
  'modules/briefing',
  'modules/labs',
  'modules/meds',
  'modules/symptoms',
  'modules/timeline',
  'modules/costs',
  'modules/files',
  'modules/memos',
  'modules/dates',
  'modules/patient',
  'modules/knowledge',
  'modules/settings',
  'modules/tags',
  'app'
];

function build() {
  let html = read('index.html');
  // 校验 index.html 的 <script src="js/..."> 与 scripts 白名单 1:1 顺序一致
  const htmlScripts = [...html.matchAll(/<script src="js\/([^"]+)\.js"><\/script>/g)].map(m => m[1]);
  if (htmlScripts.length !== scripts.length || htmlScripts.some((s, i) => s !== scripts[i])) {
    console.error('构建中止：index.html 的 script 列表与 build.mjs 不一致！');
    console.error('  index.html:', htmlScripts.join(', '));
    console.error('  build.mjs :', scripts.join(', '));
    process.exit(1);
  }

  html = html.replace('<link rel="stylesheet" href="css/style.css">', () => '<style>\n' + read('css/style.css') + '\n</style>');
  for (const f of scripts) {
    const tag = `<script src="js/${f}.js"></script>`;
    if (!html.includes(tag)) { console.error('未找到标签: ' + tag); process.exit(1); }
    html = html.replace(tag, () => '<script>\n' + read(`js/${f}.js`) + '\n</script>');
  }
  // 防线：内联后不应残留任何外链资源，否则单文件版离线/换目录时会缺东西
  const leftover = html.match(/<script[^>]+src=|<link[^>]+stylesheet/g);
  if (leftover) {
    console.error('构建中止：单文件版仍残留外链资源 -> ' + leftover.join(', '));
    process.exit(1);
  }
  return html;
}

const html = build();
const sizeKb = Math.round(html.length / 1024);

if (process.argv.includes('--check')) {
  if (!existsSync(out)) { console.error('✗ 交付物不存在: ' + OUT_NAME); process.exit(1); }
  if (readFileSync(out, 'utf8') === html) {
    console.log('✓ 交付物与源码同步 (' + sizeKb + ' KB)');
    process.exit(0);
  }
  console.error('✗ 交付物已过期或与源码不一致，请运行: node build.mjs');
  console.error('  （若你直接改过 dist 里的单文件，改动会被重建覆盖——请改 js/ 源码后重建）');
  process.exit(1);
}

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(out, html);
console.log('构建完成: ' + out + ' (' + sizeKb + ' KB)');
