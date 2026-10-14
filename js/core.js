'use strict';
/* ============ 微光同行 · 胶友护理台 · 核心框架 ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- 版本与品牌（唯一版本源，发版时只改这里） ---------- */
const APP_VERSION = 'V1.11';
const APP_NAME = '微光同行 · 胶友护理台';
const APP_BRAND = '胶友互助 · 微光同行病友群工具';

/* ---------- 日期工具 ---------- */
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const d2s = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const todayStr = () => d2s(new Date());
const nowTime = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
function addDays(s, n) { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return d2s(d); }
function daysBetween(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5); }
function weekday(s) { return '周' + WEEK[new Date(s + 'T00:00:00').getDay()]; }
function fmtDate(s) { if (!s) return ''; const p = s.split('-'); return (+p[1]) + '月' + (+p[2]) + '日'; }
function fmtDay(s) { if (!s) return ''; return s.slice(5).replace('-', '/'); }
function monthOf(s) { return (s || '').slice(0, 7); }
function greeting() { const h = new Date().getHours(); return h < 5 ? '夜深了' : h < 9 ? '早上好' : h < 12 ? '上午好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好'; }
/* 自由格式日期归一化：支持 1964-02-18 / 1964/2/18 / 1964.2.18 / 1964年2月18日 / 19640218 / 1964年2月 */
function normDate(s) {
  s = String(s == null ? '' : s).trim();
  if (!s) return '';
  const m = s.match(/^(\d{4})[\/\-\.年](\d{1,2})(?:[\/\-\.月](\d{1,2}))?日?$/);
  if (m) {
    const ymd = m[1] + '-' + String(+m[2]).padStart(2, '0');
    return m[3] ? ymd + '-' + String(+m[3]).padStart(2, '0') : ymd;
  }
  const digits = s.replace(/\D/g, '');
  if (digits.length === 8) return digits.slice(0, 4) + '-' + digits.slice(4, 6) + '-' + digits.slice(6, 8);
  if (digits.length === 6) return digits.slice(0, 4) + '-' + digits.slice(4, 6);
  return s;
}

/* ---------- 状态与存储 ---------- */
let S = null;
let idb = null;
let storeMode = 'idb';
function defaultState() {
  return {
    version: 1, createdAt: Date.now(), initialized: false,
    patient: { name: '', gender: '', birth: '', phone: '', diagnosis: '', molecular: '', surgeryDate: '', allergy: '', chronic: '', note: '' },
    phases: [], labs: [], meds: [], medLogs: [], symptoms: [], timeline: [], costs: [], memos: [], dates: [], files: [],
    schedule: [], soothing: [], memory: { identity: {}, items: [] }, knowledge: { custom: [] },
    checkins: {}, settings: { bigFont: false }
  };
}
function openDB() {
  return new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('no idb'));
    const rq = indexedDB.open('weiguang-care', 1);
    rq.onupgradeneeded = e => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      if (!d.objectStoreNames.contains('snaps')) d.createObjectStore('snaps', { keyPath: 'id' });
    };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
}
function idbGet(store, key) { return new Promise((res, rej) => { const r = idb.transaction(store).objectStore(store).get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
function idbPut(store, key, val) { return new Promise((res, rej) => { const t = idb.transaction(store, 'readwrite'); const os = t.objectStore(store); if (store === 'snaps') os.put(val); else os.put(val, key); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
function idbAll(store) { return new Promise((res, rej) => { const r = idb.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error); }); }
function idbDel(store, key) { return new Promise((res, rej) => { const t = idb.transaction(store, 'readwrite'); t.objectStore(store).delete(key); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
async function initStore() {
  try { idb = await openDB(); S = (await idbGet('kv', 'state')) || defaultState(); storeMode = 'idb'; }
  catch (e) { idb = null; storeMode = 'ls'; S = JSON.parse(localStorage.getItem('weiguang-care') || 'null') || defaultState(); }
}
let _saveT = null;
function save() { clearTimeout(_saveT); _saveT = setTimeout(saveNow, 350); }
function saveNow() {
  if (storeMode === 'idb' && idb) { idbPut('kv', 'state', S).catch(() => { try { localStorage.setItem('weiguang-care', JSON.stringify(S)); } catch (_) { } }); }
  else { try { localStorage.setItem('weiguang-care', JSON.stringify(S)); } catch (_) { toast('本机存储空间不足，请到"我的"导出备份', 'warn'); } }
}

/* ---------- 路由 ---------- */
const Routes = {};
let current = { view: 'today', params: {} };
let lastHash = '', prevHash = '';
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [v, id] = h.split('/');
  current = { view: Routes[v] ? v : 'today', params: { id } };
}
function go(view, params) {
  const h = '#/' + view + (params && params.id ? '/' + params.id : '');
  if (location.hash === h) render(); else location.hash = h;
}
window.addEventListener('hashchange', () => { prevHash = lastHash; lastHash = location.hash; parseHash(); render(); });

function render() {
  const r = Routes[current.view] || Routes.today;
  $('#topTitle').textContent = r.title || '微光同行护理台';
  const bk = $('#topBack');
  if (r.back) { bk.classList.add('show'); } else { bk.classList.remove('show'); }
  $$('#tabbar .tab').forEach(el => el.classList.toggle('on', el.dataset.view === (r.tab || 'today')));
  const footer = '<footer class="foot"><b>胶友互助 · 微光同行病友群工具</b><br>数据仅保存在本机 · 内容不构成医疗建议 · 请务必遵从主治医生意见</footer>';
  const main = $('#main');
  main.innerHTML = r.render(current.params || {}) + footer;
  try { enhanceChipBars(); } catch (e) { console.error(e); } /* 标签条按实际渲染高度决定是否折叠 */
  if (r.after) try { r.after(current.params || {}); } catch (e) { console.error(e); }
  window.scrollTo(0, 0);
}
const Actions = {};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const fn = Actions[t.dataset.act];
  if (fn) { const r = fn(t, e); if (r === false) e.preventDefault(); }
});
Actions.back = () => { if (prevHash && prevHash !== location.hash) history.back(); else go('today'); };
Actions.tab = el => go(el.dataset.view);

/* ---------- Toast / 弹层 ---------- */
let _toastT = null;
function toast(msg, type) {
  const r = $('#toast-root');
  r.innerHTML = '<div class="toast ' + (type || '') + '">' + esc(msg) + '</div>';
  clearTimeout(_toastT);
  _toastT = setTimeout(() => r.innerHTML = '', 2600);
}
let _modalCleanT = null;
function openSheet(html) {
  const root = $('#modal-root');
  clearTimeout(_modalCleanT); /* 关闭后立即重开表单时，取消上一次的延迟清空，避免新表单被误删 */
  root.innerHTML = '<div class="mask" data-act="modalClose"></div><div class="sheet">' + html + '</div>';
  requestAnimationFrame(() => root.classList.add('on'));
  setTimeout(() => root.classList.add('on'), 90); /* 后台标签页rAF会被节流，加兜底确保弹层显影 */
}
function closeModal() {
  const root = $('#modal-root');
  root.classList.remove('on');
  clearTimeout(_modalCleanT);
  _modalCleanT = setTimeout(() => { root.innerHTML = ''; }, 200);
}
Actions.modalClose = closeModal;
function confirmSheet(msg, onOk, okText, danger) {
  openSheet('<div class="confirm"><p>' + msg + '</p><div class="row"><button class="btn plain" type="button" data-act="modalClose">取消</button><button class="btn ' + (danger === false ? '' : 'danger') + '" type="button" id="cfOk">' + esc(okText || '确认') + '</button></div></div>');
  $('#cfOk').onclick = () => { closeModal(); onOk(); };
}

/* ---------- 通用表单 ---------- */
const formTmp = { images: {} };
/* 把字段列表渲染为 HTML；支持 type:'collapse' 折叠分组（把长表单收起来，首屏只留最常用的）
   用法：在字段流里插入 { type:'collapse', label:'分组名', open:true|false }，
   其后的字段都归入该分组，直到下一个 collapse 出现。 */
function fieldsHtml(fields) {
  let out = '';
  let open = false;
  for (const f of fields) {
    if (f.type === 'collapse') {
      if (open) out += '</div></details>';
      out += '<details class="fgroup"' + (f.open ? ' open' : '') + '><summary class="fhead">' + esc(f.label) + '</summary><div class="fwrap">';
      open = true;
      continue;
    }
    out += fieldHtml(f);
  }
  if (open) out += '</div></details>';
  return out;
}
function fieldHtml(f) {
  const v = f.value === undefined || f.value === null ? '' : f.value;
  const req = f.required ? ' required' : '';
  let inner = '';
  if (f.type === 'head') return '<div class="fhead">' + esc(f.label) + '</div>';
  if (f.type === 'select') {
    inner = '<select name="' + f.key + '"' + req + '>' + (f.options || []).map(o => {
      const val = typeof o === 'object' ? o.v : o, txt = typeof o === 'object' ? o.t : o;
      return '<option value="' + esc(val) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(txt) + '</option>';
    }).join('') + '</select>';
  } else if (f.type === 'textarea') {
    inner = '<textarea name="' + f.key + '" rows="' + (f.rows || 3) + '" placeholder="' + esc(f.placeholder || '') + '"' + req + '>' + esc(v) + '</textarea>';
  } else if (f.type === 'switch') {
    return '<label class="fldswitch"><span style="font-size:14px;font-weight:600">' + esc(f.label) + '</span><input type="checkbox" class="sw" name="' + f.key + '"' + (v ? ' checked' : '') + '></label>';
  } else if (f.type === 'images') {
    return '<div class="fld imgfld"><span class="fl">' + esc(f.label) + '</span><div class="thumbs" data-imgkey="' + f.key + '"></div></div>';
  } else if (f.type === 'hint') {
    return '<div class="fld" style="background:var(--primary-soft);border-radius:11px;padding:10px 12px;font-size:12.5px;color:#134e4a">' + f.label + '</div>';
  } else {
    inner = '<input type="' + (f.type || 'text') + '" name="' + f.key + '" value="' + esc(v) + '" placeholder="' + esc(f.placeholder || '') + '" step="' + (f.step || 'any') + '"' + req + (f.min !== undefined ? ' min="' + f.min + '"' : '') + (f.max !== undefined ? ' max="' + f.max + '"' : '') + '>';
  }
  return '<label class="fld"><span class="fl">' + esc(f.label) + (f.required ? '<i>*</i>' : '') + '</span>' + inner + (f.hint ? '<em class="fh">' + esc(f.hint) + '</em>' : '') + '</label>';
}
function drawThumbs(key) {
  const el = $('#fform .thumbs[data-imgkey="' + key + '"]');
  if (!el) return;
  const arr = formTmp.images[key] || [];
  el.innerHTML = arr.map((u, i) => '<div class="thumb"><img src="' + u + '" data-act="prevThumb" data-key="' + key + '" data-i="' + i + '"><button type="button" class="tdel" data-act="delImg" data-key="' + key + '" data-i="' + i + '">✕</button></div>').join('') +
    '<div class="rowgap"><div class="addimg" data-act="pickImg" data-key="' + key + '">＋ 相册</div><div class="addimg" data-act="pickCam" data-key="' + key + '">📷 拍照</div></div>';
}
function openForm(opts) {
  formTmp.images = {};
  opts.fields.forEach(f => { if (f.type === 'images') formTmp.images[f.key] = [...(f.value || [])]; });
  openSheet('<div class="sheet-head"><b>' + esc(opts.title) + '</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div>' +
    '<form id="fform">' + fieldsHtml(opts.fields) +
    '<div class="form-actions"><button type="button" class="btn plain" data-act="modalClose">取消</button><button class="btn" type="submit">' + esc(opts.submit || '保存') + '</button></div></form>');
  opts.fields.forEach(f => { if (f.type === 'images') drawThumbs(f.key); });
  const form = $('#fform');
  form.onsubmit = e => {
    e.preventDefault();
    const data = {};
    for (const f of opts.fields) {
      if (f.type === 'head' || f.type === 'hint' || f.type === 'collapse') continue;
      if (f.type === 'images') { data[f.key] = (formTmp.images[f.key] || []).slice(); continue; }
      const el = form.querySelector('[name="' + f.key + '"]');
      if (!el) continue;
      data[f.key] = f.type === 'switch' ? el.checked : el.value;
      if (f.required && (data[f.key] === '' || data[f.key] == null)) { toast('请填写「' + f.label + '」', 'warn'); return; }
    }
    const r = opts.onSubmit(data);
    if (r !== false) { closeModal(); save(); render(); }
  };
  if (opts.onOpen) opts.onOpen(form);
}
Actions.pickImg = el => pickFiles(el.dataset.key, false);
Actions.pickCam = el => pickFiles(el.dataset.key, true);
function pickFiles(key, cam) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*,.pdf'; inp.multiple = true;
  if (cam) { inp.accept = 'image/*'; inp.capture = 'environment'; }
  inp.onchange = async () => {
    for (const f of inp.files) {
      let url = await fileToDataUrl(f);
      if (/^data:image/.test(url) && f.size > 200 * 1024) { try { url = await compressImage(url); } catch (_) { } }
      formTmp.images[key] = formTmp.images[key] || [];
      formTmp.images[key].push(url);
    }
    drawThumbs(key);
  };
  inp.click();
}
Actions.delImg = el => { const a = formTmp.images[el.dataset.key] || []; a.splice(+el.dataset.i, 1); drawThumbs(el.dataset.key); };
Actions.prevThumb = el => openLightbox(formTmp.images[el.dataset.key] || [], +el.dataset.i);

/* ---------- 图片工具 ---------- */
function fileToDataUrl(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); }); }
function compressImage(dataUrl, max, q) {
  max = max || 1600; q = q || 0.72;
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      let w = img.width, h = img.height;
      if (Math.max(w, h) > max) { const k = max / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = rej;
    img.src = dataUrl;
  });
}

/* ---------- 图片条 & Lightbox ---------- */
const stripMap = {}; let stripN = 0;
function imgStrip(urls) {
  urls = (urls || []).filter(Boolean);
  if (!urls.length) return '';
  const id = 's' + (++stripN);
  stripMap[id] = urls;
  return '<div class="strip">' + urls.map((u, i) => '<img src="' + u + '" data-act="lb" data-s="' + id + '" data-i="' + i + '">').join('') + '</div>';
}
let lbList = [], lbIdx = 0;
function openLightbox(list, idx) {
  lbList = list || []; lbIdx = idx || 0;
  drawLb();
  $('#lb-ov').classList.add('on');
}
function drawLb() {
  const ov = $('#lb-ov');
  if (!lbList.length) { ov.classList.remove('on'); ov.innerHTML = ''; return; }
  ov.innerHTML = '<div class="lb"><img src="' + lbList[lbIdx] + '">' +
    '<div class="lb-bar"><button type="button" data-act="lbPrev">‹ 上一张</button><span style="color:#9ca3af;font-size:12px">' + (lbIdx + 1) + '/' + lbList.length + '</span>' +
    '<a href="' + lbList[lbIdx] + '" download="图片-' + (lbIdx + 1) + '">下载</a><button type="button" data-act="lbOcr">识别文字</button><button type="button" data-act="lbNext">下一张 ›</button></div>' +
    '<div class="lb-text" id="lbText"></div></div>';
}
Actions.lb = el => openLightbox(stripMap[el.dataset.s] || [], +el.dataset.i);
Actions.lbPrev = () => { lbIdx = (lbIdx - 1 + lbList.length) % lbList.length; drawLb(); };
Actions.lbNext = () => { lbIdx = (lbIdx + 1) % lbList.length; drawLb(); };
Actions.lbClose = () => { $('#lb-ov').classList.remove('on'); $('#lbText').textContent = ''; };
Actions.lbOcr = async () => {
  const t = $('#lbText');
  t.textContent = '正在识别（首次需联网下载中文模型，约15MB）…';
  try {
    const txt = await ocrImage(lbList[lbIdx], (st, p) => { t.textContent = ocrStatusCN(st) + ' ' + Math.round((p || 0) * 100) + '%'; });
    t.textContent = txt.trim() || '（未识别到文字）';
  } catch (e) { t.textContent = '识别失败（可能未联网）。'; }
};

/* ---------- 下载 / 复制 ---------- */
function downloadFile(name, content, mime) {
  const blob = new Blob([content], { type: (mime || 'text/plain') + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
}
function toCsv(rows) { return rows.map(r => r.map(c => { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',')).join('\r\n'); }
function copyText(txt) {
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('已复制'), () => fallbackCopy(txt));
  else fallbackCopy(txt);
}
function fallbackCopy(txt) {
  const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); toast('已复制'); } catch (_) { toast('复制失败', 'warn'); }
  ta.remove();
}

/* ---------- 通用数据工具 ---------- */
function byId(list, id) { return (list || []).find(x => x.id === id); }
function delById(list, id) { const i = (list || []).findIndex(x => x.id === id); if (i > -1) list.splice(i, 1); }
function sortByDate(list, key, tKey) { return list.sort((a, b) => ((b[key] || '') + (tKey ? b[tKey] || '' : '')).localeCompare((a[key] || '') + (tKey ? a[tKey] || '' : ''))); }
function getPhase(id) { return byId(S.phases, id); }
function activePhase() { const t = todayStr(); return S.phases.find(p => p.start && p.start <= t && (!p.end || p.end >= t)) || null; }
function phaseTag(id, short) {
  const p = getPhase(id);
  if (!p) return '';
  return '<span class="tiny muted"><span class="dot" style="background:' + (p.color || '#0e7c6b') + '"></span>' + esc(p.name) + '</span>';
}
function phaseOptions(sel) {
  return [{ v: '', t: '不关联阶段' }].concat(S.phases.map(p => ({ v: p.id, t: p.name })));
}
function emptyBox(icon, text, btn) {
  return '<div class="empty"><div class="big">' + icon + '</div>' + esc(text) + (btn ? '<div style="margin-top:12px">' + btn + '</div>' : '') + '</div>';
}
function card(title, inner, actions, cls) {
  return '<section class="card ' + (cls || '') + '">' + (title ? '<div class="card-h"><b>' + title + '</b>' + (actions ? '<span class="card-a">' + actions + '</span>' : '') + '</div>' : '') + inner + '</section>';
}

/* ---------- 标签 / 筛选条（换行显示 + 超行折叠） ----------
   旧实现是横向滚动且隐藏滚动条，既没有"右侧还有内容"的提示，桌面端滚轮也不横向滚动，
   标签等于被藏起来（实测：药品标签 7 个藏 3 个、化验趋势指标 8 个藏 4 个，家属筛不到）。
   改为换行显示 —— 一屏可见、一次点击直达；只有标签多到超过 3 行时才收起尾部，
   并给出「展开全部」按钮。展开状态按 key 记忆，重渲染后保持。
   用法：chipBar('<span class="chip">…</span>…', { key:'meds.tags', collapse:true, style:'margin:0 0 8px' })
   collapse 只给「筛选」用；纯信息展示（如首页提醒中心的倒数条）不要折叠，别把内容藏起来。 */
const CHIP_MAX_ROWS = 3;
const _chipOpen = {};
let _chipN = 0;
function chipBar(inner, opts) {
  opts = opts || {};
  return '<div class="chips-wrap"' + (opts.key ? ' data-chipbar="' + esc(opts.key) + '"' : '') +
    (opts.collapse ? ' data-collapse="1"' : '') + (opts.style ? ' style="' + opts.style + '"' : '') + '>' + inner + '</div>';
}
function enhanceChipBars() {
  $$('.chips-wrap').forEach(box => {
    const chips = $$('.chip', box).filter(c => !c.classList.contains('chip-toggle'));
    let btn = box.querySelector('.chip-toggle');
    const showAll = () => chips.forEach(c => c.classList.remove('chip-hide'));
    if (box.dataset.collapse !== '1' || chips.length < 2) { if (btn) btn.remove(); showAll(); return; }
    const ch = chips[0].offsetHeight;
    if (!ch) return; /* 容器未渲染（隐藏/无布局）时跳过，等下次 render */
    if (!btn) { btn = document.createElement('button'); btn.type = 'button'; btn.className = 'chip chip-toggle'; btn.dataset.act = 'chipToggle'; box.appendChild(btn); }
    showAll();
    const key = box.dataset.chipbar || (box.dataset.chipbar = 'anon' + (++_chipN));
    const limit = ch * CHIP_MAX_ROWS + 8 * (CHIP_MAX_ROWS - 1) + 1;
    if (_chipOpen[key]) { btn.textContent = '收起 ▴'; return; }
    if (box.offsetHeight <= limit) { btn.remove(); return; } /* 3 行内放得下：不折叠 */
    /* 逐条从尾部收起，直到「可见标签 + 展开按钮」不超过 3 行 */
    for (let n = chips.length - 1; n >= 1; n--) {
      chips.forEach((c, i) => c.classList.toggle('chip-hide', i >= n));
      if (box.offsetHeight <= limit) break;
    }
    btn.textContent = '展开全部 ▾';
  });
}
Actions.chipToggle = el => {
  const box = el.closest('.chips-wrap');
  if (!box) return;
  const key = box.dataset.chipbar || '';
  _chipOpen[key] = !_chipOpen[key];
  enhanceChipBars();
};
let _chipRzT = null;
window.addEventListener('resize', () => { clearTimeout(_chipRzT); _chipRzT = setTimeout(() => { try { enhanceChipBars(); } catch (e) { } }, 200); });
function daysText(s) {
  if (!s) return '';
  const d = daysBetween(todayStr(), s);
  if (d === 0) return '今天';
  if (d === 1) return '明天';
  if (d === -1) return '昨天';
  return d > 0 ? d + '天后' : '已过' + (-d) + '天';
}
