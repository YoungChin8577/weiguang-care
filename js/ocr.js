'use strict';
/* ============ OCR 双引擎 ============
   主引擎：PaddleOCR（PaddleJS 浏览器版，中文识别精度显著优于 Tesseract，模型在百度云、国内下载快）
   备用引擎：Tesseract.js + 4.0.0_best 高精度中文模型 + 图像预处理（放大/灰度/对比度拉伸）+ psm6
   两引擎输出的文字都进入智能解析管线 parseLabText（模糊别名纠错 / 数值智能截取 / 小数丢失修复） */
const OCRS = { paddle: null, tess: null, lastEngine: '' };

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res();
    s.onerror = () => { OCRS.paddle = null; rej(new Error('脚本加载失败: ' + src)); };
    document.head.appendChild(s);
  });
}
function ocrStatusCN(st) {
  if (!st) return '';
  if (/loading.*core|loading.*tesseract/i.test(st)) return '加载识别核心…';
  if (/initializ/i.test(st)) return '初始化引擎…';
  if (/loading.*language|loading.*traineddata/i.test(st)) return '下载高精度中文模型（首次约20MB，之后离线可用）…';
  if (/recognizing/i.test(st)) return '识别中…';
  return st;
}

/* 图像预处理：放大到≥1600px + 灰度 + 对比度拉伸（min-max），提升拍照小字与低对比度化验单识别率 */
function preprocessImage(dataUrl, targetW) {
  targetW = targetW || 1600;
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth, h = img.naturalHeight;
        const k = Math.min(3, Math.max(1, targetW / w));
        w = Math.round(w * k); h = Math.round(h * k);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d');
        x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
        x.drawImage(img, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h), px = d.data;
        let mn = 255, mx = 0;
        const g = new Uint8ClampedArray(w * h);
        for (let i = 0, p = 0; i < px.length; i += 4, p++) {
          const v = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0;
          g[p] = v; if (v < mn) mn = v; if (v > mx) mx = v;
        }
        const span = Math.max(1, mx - mn);
        for (let p = 0, i = 0; p < g.length; p++, i += 4) px[i] = px[i + 1] = px[i + 2] = ((g[p] - mn) * 255 / span) | 0;
        x.putImageData(d, 0, 0);
        res(c.toDataURL('image/png'));
      } catch (e) { res(dataUrl); }
    };
    img.onerror = () => res(dataUrl);
    img.src = dataUrl;
  });
}
function dataUrlToImage(url) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
}

/* 主引擎：PaddleOCR（emscripten 需要 Module 全局垫片，必须先于库加载设置） */
function ensurePaddle() {
  if (OCRS.paddle) return OCRS.paddle;
  OCRS.paddle = (async () => {
    window.Module = window.Module || { noInitialRun: true };
    if (!window.paddlejs || !window.paddlejs.ocr) {
      await loadScript('https://cdn.jsdelivr.net/npm/@paddlejs-models/ocr@1.2.4/lib/index.js');
    }
    const ocr = window.paddlejs && window.paddlejs.ocr;
    if (!ocr) throw new Error('window.paddlejs.ocr 不存在');
    await ocr.init();
    return ocr;
  })();
  OCRS.paddle.catch(() => { OCRS.paddle = null; });
  return OCRS.paddle;
}
/* PaddleOCR 返回结构在不同版本有差异，做兼容提取并按行拼装 */
function paddleText(ret) {
  let arr = null;
  if (Array.isArray(ret)) arr = ret.map(r => (r && r.text) || r);
  else if (ret && ret.text != null) arr = Array.isArray(ret.text) ? ret.text : [ret.text];
  else if (ret && ret.res && ret.res.text != null) arr = Array.isArray(ret.res.text) ? ret.res.text : [ret.res.text];
  if (!arr) return '';
  return arr.map(t => String(t || '').trim()).filter(Boolean).join('\n');
}

/* 备用引擎：Tesseract best 高精度模型 + psm6（worker 复用） */
async function ensureTess() {
  if (OCRS.tess) return OCRS.tess;
  if (!window.Tesseract) await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
  const worker = await window.Tesseract.createWorker('chi_sim+eng', 1, { langPath: 'https://tessdata.projectnaptha.com/4.0.0_best' });
  await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
  OCRS.tess = worker;
  return worker;
}

/* 统一入口：识别一张图，返回文本（自动选引擎，主引擎超时/失败自动降级） */
async function ocrImage(dataUrl, onProgress) {
  const msg = (s, p) => { if (onProgress) { try { onProgress(s, p); } catch (_) { } } };
  let pre = dataUrl;
  try { msg('图像预处理（放大/增强对比）…', 0.04); pre = await preprocessImage(dataUrl, 1600); } catch (_) { }
  /* ① PaddleOCR（总超时25秒） */
  try {
    msg('启动高精度中文引擎 PaddleOCR…', 0.1);
    const ocr = await Promise.race([
      ensurePaddle(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('PaddleOCR初始化超时')), 25000))
    ]);
    msg('PaddleOCR 识别中…', 0.55);
    const img = await dataUrlToImage(pre);
    const ret = await ocr.recognize(img);
    const text = paddleText(ret);
    if (text && text.trim().length >= 4) {
      OCRS.lastEngine = 'PaddleOCR高精度';
      msg('识别完成', 1);
      return text;
    }
    throw new Error('PaddleOCR结果为空');
  } catch (e) {
    console.warn('[OCR] PaddleOCR不可用，自动切换备用引擎：', e && e.message);
  }
  /* ② Tesseract 高精度管线（已实测：仿真化验单16项全对） */
  msg('切换备用引擎，下载高精度模型（首次约20MB，之后离线可用）…', 0.25);
  const worker = await ensureTess();
  msg('识别中…', 0.6);
  const ret = await worker.recognize(pre);
  OCRS.lastEngine = 'Tesseract高精度模型';
  msg('识别完成', 1);
  return (ret && ret.data && ret.data.text) || '';
}
