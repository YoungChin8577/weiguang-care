// 构建单文件版：把 css/js 内联进 dist/单文件 HTML
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
// 用 fileURLToPath 解码，兼容中文/空格路径（原 .pathname 写法在中文路径下会变成 %XX 编码而失败）
const root = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
let html = read('index.html');
html = html.replace('<link rel="stylesheet" href="css/style.css">', () => '<style>\n' + read('css/style.css') + '\n</style>');
const scripts = ['core', 'data', 'charts', 'ocr', 'modules/today', 'modules/labs', 'modules/meds', 'modules/symptoms', 'modules/timeline', 'modules/costs', 'modules/files', 'modules/memos', 'modules/dates', 'modules/patient', 'modules/knowledge', 'modules/settings', 'app'];
for (const f of scripts) {
  const tag = `<script src="js/${f}.js"></script>`;
  if (!html.includes(tag)) { console.error('未找到标签: ' + tag); process.exit(1); }
  html = html.replace(tag, () => '<script>\n' + read(`js/${f}.js`) + '\n</script>');
}
mkdirSync(join(root, 'dist'), { recursive: true });
const out = join(root, 'dist', '微光同行-胶质瘤护理台(单文件版).html');
writeFileSync(out, html);
console.log('构建完成: ' + out + ' (' + Math.round(html.length / 1024) + ' KB)');
