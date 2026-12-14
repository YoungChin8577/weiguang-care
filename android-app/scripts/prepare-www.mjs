// 将仓库根目录 Web 源码（index.html + css/ + js/）干净镜像至 android-app/www/
import { rmSync, mkdirSync, cpSync, readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = dirname(here);
const webRoot = dirname(appRoot);
const www = join(appRoot, 'www');

const indexHtml = readFileSync(join(webRoot, 'index.html'), 'utf8');
const scripts = [...indexHtml.matchAll(/<script\s+src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
if (scripts.length < 25) {
  console.error('prepare-www 中止：index.html 脚本数量异常 ->', scripts.length);
  process.exit(1);
}
for (const rel of scripts) {
  if (!existsSync(join(webRoot, rel))) {
    console.error('prepare-www 中止：缺少脚本 ->', rel);
    process.exit(1);
  }
}

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
cpSync(join(webRoot, 'index.html'), join(www, 'index.html'));
cpSync(join(webRoot, 'css'), join(www, 'css'), { recursive: true });
cpSync(join(webRoot, 'js'), join(www, 'js'), { recursive: true });

console.log(`已同步 Web 资源到 android-app/www（含 ${scripts.length} 个 JS 脚本）`);
