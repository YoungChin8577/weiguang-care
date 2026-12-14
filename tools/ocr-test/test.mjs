// OCR 新旧管线准确率对比测试：同一引擎(tesseract.js5)，对比 默认模型/psm3/原图 vs best模型/psm6/预处理
import Jimp from 'jimp';
import { createWorker } from 'tesseract.js';
import fs from 'fs';

/* —— 复用应用真实解析器（从 clinical.js + lab-parser.js 提取，保证测试=实现） —— */
const src = fs.readFileSync('../../js/clinical.js', 'utf8') + '\n' + fs.readFileSync('../../js/lab-parser.js', 'utf8');
const { parseLabText } = new Function(src + '\nreturn { parseLabText: typeof parseLabText !== "undefined" ? parseLabText : null, REF: typeof REF !== "undefined" ? REF : null };')();
if (typeof parseLabText !== 'function') { console.error('解析器提取失败'); process.exit(1); }

const TRUTH = { WBC: 3.2, NEUT: 1.4, NEUT_PCT: 45.2, LYM: 1.3, RBC: 4.0, HGB: 112, PLT: 118, ALT: 66, AST: 58, GLU: 5.6, K: 3.8, CREA: 78, TEMP: 36.8, BP_SYS: 132, BP_DIA: 86, WT: 65.5 };
const NAMES = { WBC: '白细胞', NEUT: '中性粒#', NEUT_PCT: '中性粒%', LYM: '淋巴#', RBC: '红细胞', HGB: '血红蛋白', PLT: '血小板', ALT: '谷丙', AST: '谷草', GLU: '血糖', K: '血钾', CREA: '肌酐', TEMP: '体温', BP_SYS: '收缩压', BP_DIA: '舒张压', WT: '体重' };

function score(text, label) {
  const r = parseLabText(text);
  const items = { ...r.items };
  if (r.bp) { items.BP_SYS = r.bp.sys; items.BP_DIA = r.bp.dia; }
  let ok = 0; const miss = [];
  for (const [k, v] of Object.entries(TRUTH)) {
    const got = items[k];
    const good = got != null && Math.abs(got - v) <= Math.max(0.06, Math.abs(v) * 0.01);
    if (good) ok++; else miss.push((NAMES[k] || k) + ':' + (got ?? '缺') + '(应' + v + ')');
  }
  const pct = Math.round(ok / Object.keys(TRUTH).length * 100);
  console.log('  [' + label + '] 正确 ' + ok + '/' + Object.keys(TRUTH).length + ' = ' + pct + '%' + (miss.length ? '  错误项: ' + miss.join(', ') : '  全对 ✓'));
  return pct;
}

const pre = async (file, out) => {
  const img = await Jimp.read(file);
  img.resize(1600, Jimp.AUTO).grayscale().normalize();
  const buf = await img.getBufferAsync(Jimp.MIME_PNG);
  fs.writeFileSync(out, buf);
};

console.log('== 预处理图像生成 ==');
await pre('lab-easy.png', 'pre-easy.png');
await pre('lab-hard.jpg', 'pre-hard.png');
console.log('完成 pre-easy.png / pre-hard.png\n');

console.log('== 旧管线：默认模型(fast) + 原图 + 默认psm ==');
const wOld = await createWorker('chi_sim+eng');
const oldEasy = (await wOld.recognize('lab-easy.png')).data.text;
const oldHard = (await wOld.recognize('lab-hard.jpg')).data.text;
const o1 = score(oldEasy, '清晰单');
const o2 = score(oldHard, '拍照单');
await wOld.terminate();

console.log('\n== 新管线：best高精度模型 + 1600px预处理 + psm6 ==');
const wNew = await createWorker('chi_sim+eng', 1, { langPath: 'https://tessdata.projectnaptha.com/4.0.0_best' });
await wNew.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
const newEasy = (await wNew.recognize('pre-easy.png')).data.text;
const newHard = (await wNew.recognize('pre-hard.png')).data.text;
const n1 = score(newEasy, '清晰单');
const n2 = score(newHard, '拍照单');
await wNew.terminate();

console.log('\n== 汇总 ==');
console.log('旧管线: 清晰 ' + o1 + '% / 拍照 ' + o2 + '%  平均 ' + Math.round((o1 + o2) / 2) + '%');
console.log('新管线: 清晰 ' + n1 + '% / 拍照 ' + n2 + '%  平均 ' + Math.round((n1 + n2) / 2) + '%');
fs.writeFileSync('texts-old.txt', 'EASY:\n' + oldEasy + '\n\nHARD:\n' + oldHard);
fs.writeFileSync('texts-new.txt', 'EASY:\n' + newEasy + '\n\nHARD:\n' + newHard);
console.log('识别原文已存 texts-old.txt / texts-new.txt');
