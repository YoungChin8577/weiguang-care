// 生成两张仿真化验单：清晰打印版 lab-easy.png / 模拟拍照版 lab-hard.jpg（旋转+噪点+低质量压缩）
import { createCanvas, registerFont } from 'canvas';
import fs from 'fs';

let fontOK = true;
try { registerFont('C:/Windows/Fonts/simhei.ttf', { family: 'SimHei' }); } catch (e) { fontOK = false; console.warn('SimHei加载失败:', e.message); }
try { registerFont('C:/Windows/Fonts/msyh.ttc', { family: 'MSYH' }); } catch (_) { }

const FAM = fontOK ? 'SimHei' : 'MSYH';
const W = 1100, H = 820;
const c = createCanvas(W, H);
const x = c.getContext('2d');
x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
x.fillStyle = '#111';
x.font = 'bold 40px "' + FAM + '"';
x.fillText('血液检验报告单', 350, 70);
x.font = '26px "' + FAM + '"';
const rows = [
  ['白细胞计数 WBC', '3.2 10^9/L'],
  ['中性粒细胞绝对值 NEUT#', '1.4 10^9/L'],
  ['中性粒细胞百分比 NEUT%', '45.2 %'],
  ['淋巴细胞绝对值 LYM#', '1.3 10^9/L'],
  ['红细胞计数 RBC', '4.0 10^12/L'],
  ['血红蛋白 HGB', '112 g/L'],
  ['血小板计数 PLT', '118 10^9/L'],
  ['谷丙转氨酶 ALT', '66 U/L'],
  ['谷草转氨酶 AST', '58 U/L'],
  ['空腹血糖 GLU', '5.6 mmol/L'],
  ['血钾 K', '3.8 mmol/L'],
  ['肌酐 CREA', '78 µmol/L']
];
rows.forEach((r, i) => { x.fillText(r[0], 80, 140 + i * 46); x.fillText(r[1], 660, 140 + i * 46); });
x.fillText('体温 36.8℃   血压 132/86 mmHg   体重 65.5 kg', 80, 140 + rows.length * 46 + 16);

fs.writeFileSync('lab-easy.png', c.toBuffer('image/png'));

/* 模拟拍照：旋转0.8°+噪点+低质量JPEG（jimp 写出以精确控制压缩质量） */
const c2 = createCanvas(W, H);
const x2 = c2.getContext('2d');
x2.translate(W / 2, H / 2); x2.rotate(0.014); x2.translate(-W / 2, -H / 2);
x2.drawImage(c, 0, 0);
const d = x2.getImageData(0, 0, W, H);
for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * 42; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
x2.putImageData(d, 0, 0);
fs.writeFileSync('lab-hard-raw.png', c2.toBuffer('image/png'));
const { default: Jimp } = await import('jimp');
const raw = await Jimp.read('lab-hard-raw.png');
raw.quality(45);
await raw.writeAsync('lab-hard.jpg');
console.log('生成完成: lab-easy.png / lab-hard.jpg (字体:' + FAM + ')');
