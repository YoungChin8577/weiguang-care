'use strict';
/* ============ 微光同行 · 胶友护理台 V2.0 · 核心框架 ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- 版本与品牌（唯一版本源，发版时只改这里） ---------- */
const APP_VERSION = 'V2.2';
const APP_NAME = '微光同行 · 胶友护理台';
const APP_BRAND = '胶友互助 · 微光同行';

/* ---------- 日期工具 ---------- */
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const d2s = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const todayStr = () => d2s(new Date());
const nowTime = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
function addDays(s, n) { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return d2s(d); }
/* 按日历月加减并钳制到目标月最后一天（避免 2026-01-31 + 1月 溢出成 2026-03-03） */
function addMonthsClamped(dateStr, n) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '';
  const y0 = +dateStr.slice(0, 4), m0 = +dateStr.slice(5, 7) - 1, d0 = +dateStr.slice(8, 10);
  const totalM = y0 * 12 + m0 + n;
  const ty = Math.floor(totalM / 12);
  const tm = ((totalM % 12) + 12) % 12;
  const lastDay = new Date(ty, tm + 1, 0).getDate();
  return d2s(new Date(ty, tm, Math.min(d0, lastDay)));
}
function daysBetween(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5); }
function weekday(s) { if (!s) return ''; return '周' + WEEK[new Date(s + 'T00:00:00').getDay()]; }
function fmtDate(s) { if (!s) return ''; const p = s.split('-'); if (p.length < 3) return s; return (+p[1]) + '月' + (+p[2]) + '日'; }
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

/* ---------- 状态、迁移与存储 ---------- */
let S = null;
let idb = null;
let storeMode = 'idb';

function emptyProfile() {
  return {
    whoGrade: '', subtype: '', idh: '', mgmt: '', codeletion1p19q: '', tert: '', h3k27m: '',
    otherMut: '', location: '', side: '', functionalArea: [], resection: '', kps: '',
    firstFoundDate: '', secondSurgeryDate: ''
  };
}
function emptyTreatments() {
  return {
    rt: { enabled: false, tech: '', totalDose: '', totalFractions: 30, doneFractions: 0, startDate: '', endDate: '', syncTmz: true, hospital: '', note: '' },
    ttf: { enabled: false, vendor: '', startDate: '', targetHours: 18, logs: [] },
    steroids: { enabled: false, drug: '地塞米松', steps: [] }
  };
}
function defaultState() {
  return {
    version: 2, createdAt: Date.now(), initialized: false,
    patient: { name: '', gender: '', birth: '', phone: '', diagnosis: '', molecular: '', surgeryDate: '', allergy: '', chronic: '', note: '', profile: emptyProfile() },
    treatments: emptyTreatments(),
    phases: [], labs: [], meds: [], medLogs: [], symptoms: [], timeline: [], costs: [], memos: [], dates: [], files: [],
    schedule: [], soothing: [], memory: { identity: {}, items: [] }, knowledge: { custom: [] },
    checkins: {}, pathwayChecks: {}, careChecks: {}, settings: { bigFont: false, lastBackupAt: 0, medNotify: false, isSample: false }
  };
}

/* 从旧自由文本非破坏性识别分子与分级字段（只填空白项，不删改原文本） */
function inferProfileFromText(diag, mol, p) {
  const txt = ((diag || '') + ' ' + (mol || '')).toLowerCase();
  if (!p.whoGrade) {
    if (/4级|iv级|胶母|胶质母细胞瘤|gbm|dmg|弥漫性中线/.test(txt)) p.whoGrade = '4';
    else if (/3级|iii级|间变/.test(txt)) p.whoGrade = '3';
    else if (/2级|ii级|低级别/.test(txt)) p.whoGrade = '2';
  }
  if (!p.idh) {
    if (/idh.*野生|idh\s*-?\s*wt|idh1?\/?2?\s*野生/.test(txt)) p.idh = 'wildtype';
    else if (/idh.*突变|idh[12]?\s*mut|idh\+?/.test(txt)) p.idh = 'mutant';
  }
  if (!p.mgmt) {
    if (/mgmt.*(非甲基化|未甲基化|阴性)|非甲基化/.test(txt)) p.mgmt = 'unmethylated';
    else if (/mgmt.*(甲基化|阳性)|启动子甲基化/.test(txt)) p.mgmt = 'methylated';
  }
  if (!p.codeletion1p19q) {
    if (/1p\/?19q.*(未|无|不|阴)/.test(txt)) p.codeletion1p19q = 'no';
    else if (/1p\/?19q.*(共缺|缺失|阳|有)/.test(txt)) p.codeletion1p19q = 'yes';
  }
  if (!p.h3k27m) {
    if (/h3\s*k27m.*(突变|阳性)/.test(txt)) p.h3k27m = 'mutant';
    else if (/h3\s*k27m.*(阴性|野生)/.test(txt)) p.h3k27m = 'wildtype';
  }
  if (!p.tert) {
    if (/tert.*(突变|阳性)/.test(txt)) p.tert = 'mutant';
    else if (/tert.*(野生|阴性)/.test(txt)) p.tert = 'wildtype';
  }
  if (!p.subtype || p.subtype === 'dmg_h3k27m') {
    if (p.h3k27m === 'mutant' || /中线胶质瘤|dmg/.test(txt)) p.subtype = 'dmg_other';
    else if (p.codeletion1p19q === 'yes' || /少突/.test(txt)) p.subtype = 'oligo_1p19q';
    else if (p.idh === 'mutant' || /星形/.test(txt)) p.subtype = 'astro_idh';
    else if (p.idh === 'wildtype' || /胶母|胶质母细胞瘤|gbm/.test(txt)) p.subtype = 'gbm';
    else if (p.subtype === 'dmg_h3k27m') p.subtype = 'dmg_other';
  }
  return p;
}

/* 幂等无损迁移：兼容所有 V1.x 数据/备份 */
function migrateV1ToV2(st) {
  if (!st || typeof st !== 'object') return defaultState();
  const base = defaultState();
  ['phases', 'labs', 'meds', 'medLogs', 'symptoms', 'timeline', 'costs', 'memos', 'dates', 'files', 'schedule', 'soothing'].forEach(k => {
    if (!Array.isArray(st[k])) st[k] = [];
  });
  st.patient = Object.assign({}, base.patient, st.patient || {});
  st.patient.profile = Object.assign({}, emptyProfile(), st.patient.profile || {});
  if (!Array.isArray(st.patient.profile.functionalArea)) st.patient.profile.functionalArea = [];
  inferProfileFromText(st.patient.diagnosis, st.patient.molecular, st.patient.profile);

  st.treatments = st.treatments || emptyTreatments();
  st.treatments.rt = Object.assign({}, base.treatments.rt, st.treatments.rt || {});
  st.treatments.ttf = Object.assign({}, base.treatments.ttf, st.treatments.ttf || {});
  if (!Array.isArray(st.treatments.ttf.logs)) st.treatments.ttf.logs = [];
  st.treatments.steroids = Object.assign({}, base.treatments.steroids, st.treatments.steroids || {});
  if (!Array.isArray(st.treatments.steroids.steps)) st.treatments.steroids.steps = [];

  if (!st.memory || typeof st.memory !== 'object') st.memory = { identity: {}, items: [] };
  if (!st.memory.identity) st.memory.identity = {};
  if (!Array.isArray(st.memory.items)) st.memory.items = [];
  if (!st.knowledge || typeof st.knowledge !== 'object') st.knowledge = { custom: [] };
  if (!Array.isArray(st.knowledge.custom)) st.knowledge.custom = [];
  if (!st.checkins || typeof st.checkins !== 'object') st.checkins = {};
  if (!st.pathwayChecks || typeof st.pathwayChecks !== 'object') st.pathwayChecks = {};
  if (!st.careChecks || typeof st.careChecks !== 'object') st.careChecks = {};
  st.settings = Object.assign({}, base.settings, st.settings || {});

  /* 为老药品回填 createdAt，避免新加药或迁移老药影响 7 天依从率 */
  const earliestByMed = {};
  st.medLogs.forEach(l => {
    if (l && l.medId && l.date && (!earliestByMed[l.medId] || l.date < earliestByMed[l.medId])) {
      earliestByMed[l.medId] = l.date;
    }
  });
  const fallbackCreated = st.createdAt ? d2s(new Date(st.createdAt)) : todayStr();
  st.meds.forEach(m => {
    if (m && !m.createdAt) {
      m.createdAt = earliestByMed[m.id] || (m.cycle && m.cycle.start) || fallbackCreated;
    }
  });
  /* 清理误入的轻量导出占位字符串（若旧版轻量备份被直接导入过） */
  const cleanImgs = arr => Array.isArray(arr) ? arr.filter(u => typeof u === 'string' && u.startsWith('data:')) : [];
  st.labs.forEach(r => { if (r) r.images = cleanImgs(r.images); });
  st.symptoms.forEach(r => { if (r) r.images = cleanImgs(r.images); });
  st.timeline.forEach(r => {
    if (!r) return;
    r.images = cleanImgs(r.images);
    if (Array.isArray(r.docs)) r.docs.forEach(dc => { if (dc) dc.images = cleanImgs(dc.images); });
  });
  st.costs.forEach(r => { if (r) r.images = cleanImgs(r.images); });
  st.memos.forEach(r => { if (r) r.images = cleanImgs(r.images); });
  st.files.forEach(r => { if (r) r.images = cleanImgs(r.images); });
  st.memory.items.forEach(r => { if (r) r.images = cleanImgs(r.images); });

  st.version = 2;
  return st;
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
  S = migrateV1ToV2(S);
}
let _saveT = null;
function save() { clearTimeout(_saveT); _saveT = setTimeout(saveNow, 350); }
function saveNow() {
  clearTimeout(_saveT);
  if (!S) return;
  if (storeMode === 'idb' && idb) { idbPut('kv', 'state', S).catch(() => { try { localStorage.setItem('weiguang-care', JSON.stringify(S)); } catch (_) { } }); }
  else { try { localStorage.setItem('weiguang-care', JSON.stringify(S)); } catch (_) { toast('本机存储空间不足，请到"我的"导出备份', 'warn'); } }
  if (typeof scheduleNativeMedSync === 'function') scheduleNativeMedSync();
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && S) saveNow(); });
  window.addEventListener('pagehide', () => { if (S) saveNow(); });
}

/* ---------- 路由与保滚动渲染 ---------- */
const Routes = {};
let current = { view: 'today', params: {} };
let lastHash = '', prevHash = '', _lastRenderedView = '';
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [v, id] = h.split('/');
  current = { view: Routes[v] ? v : 'today', params: { id } };
}
function go(view, params) {
  const h = '#/' + view + (params && params.id ? '/' + params.id : '');
  if (location.hash === h) render(); else location.hash = h;
}
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => { prevHash = lastHash; lastHash = location.hash; parseHash(); render(); });
}

const stripMap = {}; let stripN = 0;
function render(opts) {
  opts = opts || {};
  const r = Routes[current.view] || Routes.today;
  const viewKey = current.view + '/' + ((current.params && current.params.id) || '');
  const sameView = _lastRenderedView === viewKey;
  const keepScroll = opts.keepScroll === true || (opts.keepScroll !== false && sameView);
  const sy = keepScroll ? window.scrollY : 0;

  if (!sameView) {
    for (const k of Object.keys(stripMap)) delete stripMap[k];
    stripN = 0;
  }
  _lastRenderedView = viewKey;

  const tb = $('#topbar');
  if (tb) tb.classList.toggle('is-sub', current.view !== 'today');
  const tl = $('#topLogo');
  if (tl && !tl.firstChild && typeof BRAND_STAR_SVG === 'function') tl.innerHTML = BRAND_STAR_SVG(24);
  $('#topTitle').textContent = r.title || '微光同行护理台';
  const bk = $('#topBack');
  if (r.back) { bk.classList.add('show'); } else { bk.classList.remove('show'); }
  $$('#tabbar .tab').forEach(el => el.classList.toggle('on', el.dataset.view === (r.tab || 'today')));
  const footer = '<footer class="foot"><b class="foot-brand" data-act="showCommunity">✦ 胶友互助 · 微光同行 · 永久免费病友公益工具</b><br>数据仅保存在本机 · 内容不构成医疗建议 · 请务必遵从主治医生意见</footer>';
  const main = $('#main');
  main.innerHTML = r.render(current.params || {}) + footer;
  try { enhanceChipBars(); } catch (e) { console.error(e); }
  if (r.after) try { r.after(current.params || {}); } catch (e) { console.error(e); }
  if (keepScroll) window.scrollTo(0, sy); else window.scrollTo(0, 0);
}
const Actions = {};
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const fn = Actions[t.dataset.act];
    if (fn) { const r = fn(t, e); if (r === false) e.preventDefault(); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const lb = $('#lb-ov');
    if (lb && lb.classList.contains('on')) { Actions.lbClose(); return; }
    const md = $('#modal-root');
    if (md && md.classList.contains('on')) closeModal();
  });
}
Actions.back = () => { if (prevHash && prevHash !== location.hash) history.back(); else go('today'); };
Actions.tab = el => go(el.dataset.view);

/* ---------- Toast / 弹层 ---------- */
let _toastT = null;
function toast(msg, type) {
  const r = $('#toast-root');
  r.innerHTML = '<div class="toast ' + (type || '') + '">' + esc(msg) + '</div>';
  clearTimeout(_toastT);
  _toastT = setTimeout(() => { r.innerHTML = ''; }, 2600);
}
let _modalCleanT = null;
function openSheet(html) {
  const root = $('#modal-root');
  clearTimeout(_modalCleanT);
  root.innerHTML = '<div class="mask" data-act="modalClose"></div><div class="sheet">' + html + '</div>';
  requestAnimationFrame(() => root.classList.add('on'));
  setTimeout(() => root.classList.add('on'), 90);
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

/* ---------- 挂载 DOM 的文件选择器（兼容 iOS Safari） ---------- */
function mountFileInput(attrs, onChange) {
  let host = $('#file-picker-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'file-picker-host';
    host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden';
    document.body.appendChild(host);
  }
  host.innerHTML = '';
  const inp = document.createElement('input');
  inp.type = 'file';
  if (attrs.accept) inp.accept = attrs.accept;
  if (attrs.multiple) inp.multiple = true;
  if (attrs.capture) inp.capture = attrs.capture;
  inp.onchange = async () => {
    try { await onChange(inp); } finally { inp.remove(); }
  };
  host.appendChild(inp);
  inp.click();
}

/* ---------- 通用表单 ---------- */
const formTmp = { images: {} };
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
  } else if (f.type === 'checks') {
    const sel = Array.isArray(v) ? v : [];
    inner = '<div class="check-grid">' + (f.options || []).map(o => {
      const val = typeof o === 'object' ? o.v : o, txt = typeof o === 'object' ? o.t : o;
      return '<label class="chk-pill"><input type="checkbox" name="' + f.key + '" value="' + esc(val) + '"' + (sel.includes(val) ? ' checked' : '') + '><span>' + esc(txt) + '</span></label>';
    }).join('') + '</div>';
    return '<div class="fld"><span class="fl">' + esc(f.label) + '</span>' + inner + (f.hint ? '<em class="fh">' + esc(f.hint) + '</em>' : '') + '</div>';
  } else if (f.type === 'textarea') {
    inner = '<textarea name="' + f.key + '" rows="' + (f.rows || 3) + '" placeholder="' + esc(f.placeholder || '') + '"' + req + '>' + esc(v) + '</textarea>';
  } else if (f.type === 'switch') {
    return '<label class="fldswitch"><span style="font-size:.94rem;font-weight:600">' + esc(f.label) + '</span><input type="checkbox" class="sw" name="' + f.key + '"' + (v ? ' checked' : '') + '></label>';
  } else if (f.type === 'images') {
    return '<div class="fld imgfld"><span class="fl">' + esc(f.label) + '</span><div class="thumbs" data-imgkey="' + f.key + '"></div></div>';
  } else if (f.type === 'hint') {
    return '<div class="fld" style="background:var(--primary-soft);border-radius:11px;padding:.62rem .78rem;font-size:.82rem;color:#134e4a">' + f.label + '</div>';
  } else {
    inner = '<input type="' + (f.type || 'text') + '" name="' + f.key + '" value="' + esc(v) + '" placeholder="' + esc(f.placeholder || '') + '" step="' + (f.step || 'any') + '"' + req + (f.min !== undefined ? ' min="' + f.min + '"' : '') + (f.max !== undefined ? ' max="' + f.max + '"' : '') + '>';
  }
  return '<label class="fld"><span class="fl">' + esc(f.label) + (f.required ? '<i>*</i>' : '') + '</span>' + inner + (f.hint ? '<em class="fh">' + esc(f.hint) + '</em>' : '') + '</label>';
}
function drawThumbs(key) {
  const el = $('#fform .thumbs[data-imgkey="' + key + '"]');
  if (!el) return;
  const arr = formTmp.images[key] || [];
  el.innerHTML = arr.map((u, i) => {
    const isImg = typeof u === 'string' && u.startsWith('data:image');
    return '<div class="thumb">' +
      (isImg ? '<img src="' + u + '" data-act="prevThumb" data-key="' + key + '" data-i="' + i + '">' : '<div class="pdf-tag">📄<br>文件</div>') +
      '<button type="button" class="tdel" data-act="delImg" data-key="' + key + '" data-i="' + i + '">✕</button></div>';
  }).join('') +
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
      if (f.type === 'checks') {
        data[f.key] = [...form.querySelectorAll('input[type=checkbox][name="' + f.key + '"]:checked')].map(x => x.value);
        continue;
      }
      const el = form.querySelector('[name="' + f.key + '"]');
      if (!el) continue;
      data[f.key] = f.type === 'switch' ? el.checked : el.value;
      if (f.required && (data[f.key] === '' || data[f.key] == null)) { toast('请填写「' + f.label + '」', 'warn'); return; }
    }
    const r = opts.onSubmit(data);
    if (r !== false) { closeModal(); save(); render({ keepScroll: true }); }
  };
  if (opts.onOpen) opts.onOpen(form);
}
Actions.pickImg = el => pickFiles(el.dataset.key, false);
Actions.pickCam = el => pickFiles(el.dataset.key, true);
function pickFiles(key, cam) {
  mountFileInput(
    cam ? { accept: 'image/*', capture: 'environment', multiple: true } : { accept: 'image/*,.pdf', multiple: true },
    async inp => {
      for (const f of inp.files) {
        let url = await fileToDataUrl(f);
        if (/^data:image/.test(url) && f.size > 200 * 1024) { try { url = await compressImage(url); } catch (_) { } }
        formTmp.images[key] = formTmp.images[key] || [];
        formTmp.images[key].push(url);
      }
      drawThumbs(key);
    }
  );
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
function imgStrip(urls) {
  urls = (urls || []).filter(u => typeof u === 'string' && u.startsWith('data:image'));
  if (!urls.length) return '';
  const id = 's' + (++stripN);
  stripMap[id] = urls;
  return '<div class="strip">' + urls.map((u, i) => '<img src="' + u + '" data-act="lb" data-s="' + id + '" data-i="' + i + '">').join('') + '</div>';
}
let lbList = [], lbIdx = 0;
function openLightbox(list, idx) {
  const imgs = (list || []).filter(u => typeof u === 'string' && u.startsWith('data:image'));
  if (!imgs.length) { toast('当前没有可预览的图片（PDF请点下载打开）', 'warn'); return; }
  const target = (list || [])[idx || 0];
  lbList = imgs;
  lbIdx = Math.max(0, imgs.indexOf(target));
  drawLb();
  $('#lb-ov').classList.add('on');
}
function drawLb() {
  const ov = $('#lb-ov');
  if (!lbList.length) { Actions.lbClose(); return; }
  ov.innerHTML = '<div class="lb" data-act="lbBackdrop">' +
    '<button type="button" class="lb-close" data-act="lbClose" aria-label="关闭">✕</button>' +
    '<img src="' + lbList[lbIdx] + '">' +
    '<div class="lb-bar"><button type="button" data-act="lbPrev">‹ 上一张</button><span style="color:#9ca3af;font-size:.8rem">' + (lbIdx + 1) + '/' + lbList.length + '</span>' +
    '<button type="button" data-act="lbDl">下载</button><button type="button" data-act="lbOcr">识别文字</button><button type="button" data-act="lbNext">下一张 ›</button>' +
    '<button type="button" data-act="lbClose">关闭</button></div>' +
    '<div class="lb-text" id="lbText"></div></div>';
}
Actions.lb = el => openLightbox(stripMap[el.dataset.s] || [], +el.dataset.i);
Actions.lbPrev = (el, e) => { if (e) e.stopPropagation(); lbIdx = (lbIdx - 1 + lbList.length) % lbList.length; drawLb(); };
Actions.lbNext = (el, e) => { if (e) e.stopPropagation(); lbIdx = (lbIdx + 1) % lbList.length; drawLb(); };
Actions.lbBackdrop = (el, e) => { if (e && e.target === el) Actions.lbClose(); };
Actions.lbClose = () => {
  const ov = $('#lb-ov');
  if (!ov) return;
  ov.classList.remove('on');
  ov.innerHTML = '';
  lbList = [];
};
Actions.lbDl = (el, e) => {
  if (e) e.stopPropagation();
  const url = lbList[lbIdx];
  if (!url) return;
  const fname = '微光同行图片-' + (lbIdx + 1);
  if (typeof isNativeApp === 'function' && isNativeApp() && typeof nativeShareDataUrl === 'function') {
    nativeShareDataUrl(fname, url);
    return;
  }
  const a = document.createElement('a');
  a.href = url; a.download = fname;
  document.body.appendChild(a); a.click();
  setTimeout(() => a.remove(), 1000);
};
Actions.lbOcr = async (el, e) => {
  if (e) e.stopPropagation();
  const t = $('#lbText');
  t.textContent = '正在识别（首次需联网下载中文模型，约20MB）…';
  try {
    const txt = await ocrImage(lbList[lbIdx], (st, p) => { t.textContent = ocrStatusCN(st) + ' ' + Math.round((p || 0) * 100) + '%'; });
    t.textContent = txt.trim() || '（未识别到文字）';
  } catch (err) { t.textContent = '识别失败（可能未联网）。可在检查记录里用"直接粘贴文字"录入。'; }
};

/* ---------- 下载 / 复制 ---------- */
function downloadFile(name, content, mime) {
  if (typeof isNativeApp === 'function' && isNativeApp() && typeof nativeExportFile === 'function') {
    nativeExportFile(name, content, mime);
    return;
  }
  let payload = content;
  if (mime === 'text/csv' && typeof payload === 'string' && !payload.startsWith('\ufeff')) {
    payload = '\ufeff' + payload;
  }
  const blob = new Blob([payload], { type: (mime || 'text/plain') + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
}
function doPrint(html, title) {
  if (typeof isNativeApp === 'function' && isNativeApp() && typeof nativePrintHtml === 'function') {
    nativePrintHtml(html, title || '微光同行护理台');
    return;
  }
  const pa = $('#printArea');
  if (pa) pa.innerHTML = html;
  window.print();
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
function phaseTag(id) {
  const p = getPhase(id);
  if (!p) return '';
  return '<span class="tiny muted"><span class="dot" style="background:' + (p.color || '#0e7c6b') + '"></span>' + esc(p.name) + '</span>';
}
function phaseOptions() {
  return [{ v: '', t: '不关联阶段' }].concat(S.phases.map(p => ({ v: p.id, t: p.name })));
}
function emptyBox(icon, text, btn) {
  return '<div class="empty"><div class="big">' + icon + '</div>' + esc(text) + (btn ? '<div style="margin-top:12px">' + btn + '</div>' : '') + '</div>';
}
function card(title, inner, actions, cls) {
  return '<section class="card ' + (cls || '') + '">' + (title ? '<div class="card-h"><b>' + title + '</b>' + (actions ? '<span class="card-a">' + actions + '</span>' : '') + '</div>' : '') + inner + '</section>';
}

/* ---------- 标签 / 筛选条（换行显示 + 超行折叠） ---------- */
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
    if (!ch) return;
    if (!btn) { btn = document.createElement('button'); btn.type = 'button'; btn.className = 'chip chip-toggle'; btn.dataset.act = 'chipToggle'; box.appendChild(btn); }
    showAll();
    const key = box.dataset.chipbar || (box.dataset.chipbar = 'anon' + (++_chipN));
    const limit = ch * CHIP_MAX_ROWS + 8 * (CHIP_MAX_ROWS - 1) + 1;
    if (_chipOpen[key]) { btn.textContent = '收起 ▴'; return; }
    if (box.offsetHeight <= limit) { btn.remove(); return; }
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
if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => { clearTimeout(_chipRzT); _chipRzT = setTimeout(() => { try { enhanceChipBars(); } catch (e) { } }, 200); });
}
function daysText(s) {
  if (!s) return '';
  const d = daysBetween(todayStr(), s);
  if (d === 0) return '今天';
  if (d === 1) return '明天';
  if (d === -1) return '昨天';
  return d > 0 ? d + '天后' : '已过' + (-d) + '天';
}
