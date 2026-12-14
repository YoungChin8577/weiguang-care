'use strict';
/* ============ 药品管理 V2.0（支持小数剂量 / 周期准确余量 / 依从率修正 / 交互警示） ============ */
Routes.meds = { title: '药品管理', tab: 'records', back: true, render: renderMeds };

let medTagSel = '';
function medTag(id) { return (S.medTags || []).find(x => x.id === id) || null; }
function medTagChip(m) {
  const t = medTag(m && m.tagId);
  return t ? '<span class="chip ' + tagChipCls(t.id) + '">' + esc(t.name) + '</span>' : '';
}

function medPaused(m) { return !!(m && (m.active === false || (m.cycle && m.cycle.mode === 'pause'))); }
function medCycleInfo(m, date) {
  const c = m.cycle;
  if (!c) return null;
  if (c.mode === 'pause') return null;
  if (!c.start) return null;
  const el = daysBetween(c.start, date) + 1;
  if (el < 1) return null;
  if (c.mode === 'daily') {
    const len = 28;
    return { cyc: Math.floor((el - 1) / len) + 1, dayIn: ((el - 1) % len) + 1, on: true, len, daily: true, mode: 'daily' };
  }
  const on = +c.on || 5, off = +(c.off || 0);
  const len = Math.max(1, on + off);
  const dayIn = ((el - 1) % len) + 1;
  return { cyc: Math.floor((el - 1) / len) + 1, dayIn, on: dayIn <= on, len, mode: c.mode || 'custom' };
}
function todayMedPlan() {
  const t = todayStr();
  const out = [];
  for (const m of S.meds) {
    if (medPaused(m)) continue;
    const ci = medCycleInfo(m, t);
    if (ci && !ci.on) continue;
    for (const time of (m.times || [])) {
      const log = S.medLogs.find(l => l.medId === m.id && l.date === t && l.time === time);
      out.push({ m, time, status: log ? log.status : null });
    }
  }
  out.sort((a, b) => a.time.localeCompare(b.time));
  return out;
}
function medCycleText(m) {
  if (medPaused(m)) return '⏸ 暂停使用中';
  const ci = medCycleInfo(m, todayStr());
  if (!ci) return '';
  const nm = { '5-23': '5+23标准周期', '7-7': '7+7模式', daily: '每日小剂量', custom: '自定义周期' }[ci.mode] || '周期';
  if (ci.daily) return nm + ' · 第' + ci.cyc + '周期第' + ci.dayIn + '天';
  return nm + ' · 第' + ci.cyc + '周期 · ' + (ci.on ? '服药第' + ci.dayIn + '天' : '休药第' + (ci.dayIn - (+m.cycle.on || 5)) + '天');
}

/* ---------- 药品余量（周期药计入休药期，准确推算可撑自然天数） ---------- */
function adjustStock(m, delta) {
  if (m && m.stock && isFinite(m.stock.qty)) m.stock.qty = Math.max(0, Math.round(((+m.stock.qty || 0) + delta) * 100) / 100);
}
function estimateStockDays(m, fromDate) {
  if (!m || !m.stock) return null;
  const qty = +m.stock.qty || 0;
  const perDay = (m.freq || Math.min(3, (m.times || []).length) || 1) * (+m.perDose || 1);
  if (perDay <= 0) return null;
  if (!m.cycle || !m.cycle.start || m.cycle.mode === 'daily' || m.cycle.mode === 'pause') {
    return Math.floor(qty / perDay);
  }
  /* 周期类（如5+23）：从 fromDate 起逐日模拟，休药日不扣减 */
  let rem = qty;
  for (let d = 0; d < 365; d++) {
    const dt = addDays(fromDate, d);
    const ci = medCycleInfo(m, dt);
    if (!ci || ci.on) {
      if (rem < perDay) return d;
      rem = Math.round((rem - perDay) * 100) / 100;
    }
  }
  return 365;
}
function medStockAlerts() {
  const out = [];
  const t = todayStr();
  for (const m of S.meds) {
    if (!m.stock || medPaused(m)) continue;
    const st = m.stock, unit = m.doseUnit || '片';
    if (st.mode === 'auto') {
      const days = estimateStockDays(m, t);
      if (days == null) continue;
      const th = Math.max(1, +st.days || 5);
      if (days <= th) out.push({ text: '💊 ' + m.name + (m.selfpay ? '（自费）' : '') + ' 余量约撑' + days + '天（剩' + st.qty + unit + '），请尽快备药', urgent: days <= Math.max(1, Math.floor(th / 2)) });
    } else if (st.mode === 'days') {
      const n = Math.max(1, +st.days || 7);
      const el = daysBetween(st.since || t, t);
      if (el >= n) out.push({ text: '💊 ' + m.name + (m.selfpay ? '（自费）' : '') + ' 已' + el + '天未核对余量（每' + n + '天提醒一次）', urgent: false });
    }
  }
  return out;
}

function renderMeds() {
  const t = todayStr();
  let html = '';

  /* 药物安全与交互提醒 */
  const inter = medInteractionAlerts();
  if (inter.length) {
    html += card('⚕️ 在用药物交互与安全提醒', inter.map(a =>
      '<div class="alert ' + a.level + '"><span class="em">' + (a.level === 'warn' ? '⚠️' : '💡') + '</span><div><b>' + esc(a.title) + '</b>' + esc(a.advice) + '</div></div>').join(''));
  }

  if (medTagSel && !medTag(medTagSel)) medTagSel = '';
  const byTag = m => !medTagSel || m.tagId === medTagSel;
  const act = S.meds.filter(m => !medPaused(m) && byTag(m));
  const inact = S.meds.filter(m => medPaused(m) && byTag(m));
  html += '<div class="sec-title" style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
    '<span>💊 在用药品（' + act.length + (medTagSel ? ' / 共' + S.meds.filter(m => !medPaused(m)).length : '') + '）</span>' +
    '<button class="btn mini" data-act="medNew">＋ 新增药品</button></div>';

  html += chipBar(
    '<span class="chip' + (medTagSel ? '' : ' on') + '" data-act="medTagFilter" data-tag="">全部</span>' +
    (S.medTags || []).map(x => '<span class="chip' + (medTagSel === x.id ? ' on' : '') + '" data-act="medTagFilter" data-tag="' + x.id + '">' + esc(x.name) + '</span>').join(''),
    { key: 'meds.tags', collapse: true, style: 'margin:0 0 8px' });

  html += card('', act.length ? act.map(m => {
    const ci = medCycleInfo(m, t);
    let stockTxt = '';
    if (m.stock && m.stock.mode === 'auto') {
      const dd = estimateStockDays(m, t);
      if (dd != null) {
        const th = Math.max(1, +m.stock.days || 5);
        stockTxt = '<span class="chip ' + (dd <= th ? 'red' : 'blue') + '">余量约' + dd + '天</span>';
      }
    } else if (m.stock && m.stock.mode === 'days') stockTxt = '<span class="chip blue">每' + m.stock.days + '天核对余量</span>';
    else if (m.stock) stockTxt = '<span class="chip">余量 ' + (+m.stock.qty || 0) + (m.doseUnit || '') + '</span>';
    return '<div class="item" data-act="medDetail" data-id="' + m.id + '">' +
      '<span class="ic">' + (ci ? '🧪' : '💊') + '</span><div class="bd"><div class="tt">' + esc(m.name) + ' <span class="tiny muted">' + esc(m.dose || '') + '</span> ' + medTagChip(m) + stockTxt + (m.selfpay ? '<span class="chip red">自费</span>' : '') + '</div>' +
      '<div class="sub">' + ((m.times && m.times.length) ? m.times.join(' / ') : '按需服用') + (m.strength ? ' · ' + esc(m.strength) : m.spec ? ' · ' + esc(m.spec) : '') + (m.purpose ? ' · ' + esc(m.purpose) : '') + '</div>' +
      (ci ? '<div class="sub"><span class="chip blue">' + medCycleText(m) + '</span></div>' : '') + '</div><span class="rt">›</span></div>';
  }).join('') : emptyBox('💊', medTagSel ? '这个标签下还没有药品，换个标签看看' : '还没有药品，点上方"＋ 新增药品"开始建立清单',
    '<button class="btn mini" data-act="medNew">＋ 新增药品</button>'));

  if (inact.length) html += '<div class="sec-title">⏸ 已停用 / 暂停使用（' + inact.length + '）</div>' + card('', inact.map(m =>
    '<div class="item" data-act="medDetail" data-id="' + m.id + '"><span class="ic">⏸</span><div class="bd"><div class="tt" style="opacity:.65">' + esc(m.name) + ' <span class="tiny muted">' + esc(m.dose || '') + '</span> ' + medTagChip(m) + '</div><div class="sub">暂停使用 · 不打卡、不扣余量、不计依从率</div></div><span class="rt">›</span></div>').join(''));

  const cycMeds = S.meds.filter(m => !medPaused(m) && m.cycle && m.cycle.start && medCycleInfo(m, t) && medCycleInfo(m, t).daily !== true);
  if (cycMeds.length) {
    html += cycMeds.map(m => {
      const ci = medCycleInfo(m, t);
      const on = +m.cycle.on || 5, off = +(m.cycle.off || 0), len = Math.max(1, on + off);
      const cycStart = addDays(m.cycle.start, (ci.cyc - 1) * len);
      let dots = '';
      for (let i = 1; i <= len; i++) {
        const d = addDays(cycStart, i - 1);
        dots += '<span class="cyd' + (i <= on ? ' on' : '') + (d === t ? ' today' : '') + (d < t ? ' past' : '') + '">' + i + '</span>';
      }
      return card('🗓 ' + esc(m.name) + ' · 第' + ci.cyc + '周期日历',
        '<div class="cygrid">' + dots + '</div>' +
        '<p class="tiny muted" style="margin:8px 0 0">绿=服药日 · 灰=休药日 · 加框=今天 · 每' + len + '天一个周期</p>');
    }).join('');
  }

  /* 近7天依从率：排除创建前日期，并排除「医嘱跳过(skip)」 */
  let exp = 0, got = 0;
  for (let i = 1; i <= 7; i++) {
    const d = addDays(t, -i);
    for (const m of S.meds) {
      if (medPaused(m)) continue;
      if (m.createdAt && d < m.createdAt) continue;
      const ci = medCycleInfo(m, d);
      if (ci && !ci.on) continue;
      for (const time of (m.times || [])) {
        const log = S.medLogs.find(l => l.medId === m.id && l.date === d && l.time === time);
        if (log && log.status === 'skip') continue;
        exp++;
        if (log && log.status === 'taken') got++;
      }
    }
  }
  if (exp > 0) {
    const rate = Math.round(got / exp * 100);
    html += card('📊 近7天服药依从率',
      '<div class="spread"><div><span class="n" style="font-size:1.85rem;font-weight:800;color:' + (rate >= 90 ? 'var(--ok)' : rate >= 70 ? 'var(--warn)' : 'var(--danger)') + '">' + rate + '%</span><span class="tiny muted">（' + got + '/' + exp + ' 次，已剔除医嘱跳过）</span></div>' +
      '<p class="tiny muted" style="max-width:55%;margin:0">抗癫痫药漏服是发作复发常见诱因，请固定时间服药。</p></div>');
  }

  return html;
}

Actions.medDetail = el => {
  const m = byId(S.meds, el.dataset.id);
  if (!m) return;
  const t = todayStr();
  const ci = medCycleInfo(m, t);
  const est = m.stock && m.stock.mode === 'auto' ? estimateStockDays(m, t) : null;
  openSheet('<div class="sheet-head"><b>' + esc(m.name) + '</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' +
    '<table class="tb"><tr><th>用量</th><td>' + esc(m.dose || '—') + (m.strength || m.spec ? ' <span class="tiny muted">规格：' + esc(m.strength || m.spec) + '</span>' : '') + '</td></tr>' +
    '<tr><th>标签</th><td>' + (medTagChip(m) || '<span class="tiny muted">未分类（可在"编辑"中指派）</span>') + '</td></tr>' +
    '<tr><th>服药时间</th><td>' + ((m.times || []).join(' / ') || '按需') + '</td></tr>' +
    (m.selfpay ? '<tr><th>费用</th><td><span class="chip red">自费</span></td></tr>' : '') +
    (m.stock ? '<tr><th>余量</th><td><b>' + (+m.stock.qty || 0) + ' ' + (m.doseUnit || '片') + '</b>' + (medPaused(m) ? ' · ⏸ 暂停使用' : m.stock.mode === 'auto' ? ' · 约撑 ' + (est != null ? est : '?') + ' 天（剩≤' + Math.max(1, +m.stock.days || 5) + '天预警）' : m.stock.mode === 'days' ? ' · 每' + m.stock.days + '天核对' : '') + '</td></tr>' : '') +
    '<tr><th>用途</th><td>' + esc(m.purpose || '—') + '</td></tr>' +
    (medPaused(m)
      ? '<tr><th>周期</th><td>⏸ 暂停使用中' + (m.pausedAt ? '（自 ' + esc(m.pausedAt) + '）' : '') +
      (m.cycle && m.cycle.mode !== 'pause' && m.cycle.start
        ? '<br><span class="tiny muted">原周期已保留：' + ({ '5-23': '服5天停23天（5+23）', '7-7': '服7天停7天（7+7）', daily: '每日连续服用（小剂量）', custom: '服' + (m.cycle.on || '?') + '天停' + (m.cycle.off || 0) + '天' }[m.cycle.mode || 'custom'] || '') + ' · 起始' + m.cycle.start + '</span>'
        : '') +
      '<br><span class="tiny muted">暂停期间不打卡、不扣减余量、不计入依从率</span></td></tr>'
      : ci ? '<tr><th>周期</th><td>' + ({ '5-23': '服5天停23天（5+23）', '7-7': '服7天停7天（7+7）', daily: '每日连续服用（小剂量）', custom: '服' + (m.cycle.on || '?') + '天停' + (m.cycle.off || 0) + '天' }[m.cycle.mode || 'custom'] || '') + ' · 起始' + m.cycle.start + '<br>' + medCycleText(m) + '</td></tr>' : '') +
    (m.note ? '<tr><th>注意</th><td>' + esc(m.note) + '</td></tr>' : '') +
    '<tr><th>状态</th><td>' + (medPaused(m) ? '⏸ 暂停使用中（相当于已停用）' : '使用中') + '</td></tr></table>' +
    '<div class="rowgap" style="margin-top:12px"><button class="btn ghost mini" data-act="medStock" data-id="' + m.id + '">🧮 余量/预警</button><button class="btn" data-act="medMemo" data-id="' + m.id + '">📝 加备忘</button><button class="btn ghost" data-act="medEdit" data-id="' + m.id + '">编辑</button>' +
    '<button class="btn plain" data-act="medToggle" data-id="' + m.id + '">' + (medPaused(m) ? '恢复使用' : '⏸ 停用') + '</button>' +
    '<button class="btn plain" data-act="medDel" data-id="' + m.id + '">删除</button></div></div>');
};
Actions.medStock = el => {
  const m = byId(S.meds, el.dataset.id);
  if (!m) return;
  closeModal();
  setTimeout(() => openForm({ title: '余量与预警 · ' + m.name, fields: [
    { key: 'qty', label: '当前余量（按' + (m.doseUnit || '片') + '计）', type: 'number', step: '0.5', value: m.stock ? m.stock.qty : '', required: true, hint: '服药打卡会自动扣减；取药/开药后请更新' },
    { key: 'mode', label: '余量预警模式', type: 'select', options: [{ v: 'none', t: '不启用' }, { v: 'auto', t: '按用量推算（剩余天数≤阈值时预警）' }, { v: 'days', t: '固定周期提醒（每N天）' }], value: (m.stock && m.stock.mode) || 'none' },
    { key: 'days', label: '阈值天数（按用量推算=剩≤N天预警；固定周期=每N天）', type: 'number', value: (m.stock && m.stock.days) || 5, hint: '可自定义，如提前10天备药就填10' }
  ], onSubmit: d => {
    m.stock = { qty: parseFloat(d.qty) || 0, mode: d.mode, days: Math.max(1, +d.days || 5), since: todayStr() };
    toast('余量已记录' + (d.mode === 'none' ? '' : '，预警已启用'));
    setTimeout(() => { try { Actions.medDetail({ dataset: { id: m.id } }); } catch (_) { } }, 260);
  } }), 220);
};
Actions.medToggle = el => {
  const m = byId(S.meds, el.dataset.id);
  if (!m) return;
  if (medPaused(m)) {
    m.active = true;
    if (m.cycle && m.cycle.mode === 'pause') m.cycle = null;
    delete m.pausedAt;
    closeModal(); save(); render({ keepScroll: true }); toast('已恢复使用');
  } else {
    m.active = false;
    m.pausedAt = todayStr();
    closeModal(); save(); render({ keepScroll: true }); toast('已停用（暂停使用）：不打卡、不扣余量');
  }
};
Actions.medDel = el => {
  closeModal();
  confirmSheet('删除该药品及其打卡记录？', () => {
    delById(S.meds, el.dataset.id);
    S.medLogs = S.medLogs.filter(l => l.medId !== el.dataset.id);
    save(); render({ keepScroll: true }); toast('已删除');
  });
};
Actions.medEdit = el => {
  const m = byId(S.meds, el.dataset.id);
  if (!m) return;
  closeModal();
  openMedForm(m, null, true);
};
const MED_MODES = [
  { v: 'fixed', t: '每日固定时间服药' },
  { v: 'daily', t: '每日小剂量连续服用（节拍式）' },
  { v: '5-23', t: '替莫唑胺标准：服5天停23天（5+23）' },
  { v: '7-7', t: '7+7模式：服7天停7天' },
  { v: 'custom', t: '自定义服/停天数' },
  { v: 'none', t: '无固定日程（按需服用，不进每日打卡）' },
  { v: 'pause', t: '⏸ 暂停使用（不打卡、不扣余量；等同于「停用」）' }
];
function openMedForm(m, modeOverride, isEditArg) {
  const isEdit = !!(isEditArg && m && m.id);
  m = m || {};
  const cyc = m.cycle || null;
  const mode0 = modeOverride || (medPaused(m) ? 'pause' : (cyc ? (cyc.mode || 'custom') : (m.times && !m.times.length && isEdit ? 'none' : 'fixed')));
  const units = ['片', '粒', '袋', '支', 'mL', 'mg', 'g', '喷', '滴'];
  const unit0 = m.doseUnit || ((/片|粒|袋|支|mL|mg|g|喷|滴/.exec(m.dose || '') || [])[0] || '片');
  const per0 = m.perDose || parseFloat((/[\d\.]+/.exec(m.dose || '') || [])[0]) || 1;
  openForm({
    title: isEdit ? '编辑药品' : '添加药品',
    fields: [
      { key: 'name', label: '药品名称', type: 'text', value: m.name, required: true, placeholder: '如：左乙拉西坦片' },
      { key: 'strength', label: '药品规格（选填，如 0.5g/片、100mg/粒）', type: 'text', value: m.strength || m.spec || '' },
      { key: 'tag', label: '药品标签（分类）', type: 'select', options: [{ v: '', t: '未分类' }].concat((S.medTags || []).map(t => ({ v: t.id, t: t.name }))), value: m.tagId || '', hint: '标签可自定义：「我的 → 标签管理 → 药品标签」' },
      { key: 'mode', label: '用法 / 周期模式', type: 'select', options: MED_MODES, value: mode0 },
      { key: 'freq', label: '每日几次', type: 'select', options: [{ v: '1', t: '每日1次' }, { v: '2', t: '每日2次' }, { v: '3', t: '每日3次' }], value: String(m.freq || Math.min(3, Math.max(1, (m.times || []).length)) || 1) },
      { key: 'perDose', label: '每次剂量数值（支持 0.5 片或 15 mL）', type: 'number', step: '0.25', min: 0.25, value: String(per0), required: true },
      { key: 'doseUnit', label: '剂量单位', type: 'select', options: units, value: units.includes(unit0) ? unit0 : '片' },
      { key: 'times', label: '服药时刻（24小时制，逗号分隔）', type: 'text', value: (m.times || []).join(','), placeholder: '08:00,20:00', hint: '选"每日几次"自动带出推荐时刻，可改；替莫唑胺建议 21:00' },
      { key: 'selfpay', label: '是否自费', type: 'switch', value: !!m.selfpay },
      { key: 'purpose', label: '用途', type: 'text', value: m.purpose, placeholder: '如：预防癫痫' },
      { type: 'head', label: '周期设置（仅周期类模式需要）' },
      { key: 'cycStart', label: '周期起始日期（本周期第1次服药日）', type: 'date', value: cyc ? cyc.start || '' : '' },
      { key: 'cycOn', label: '每周期服药天数（自定义模式填）', type: 'number', value: cyc && cyc.mode !== 'daily' ? cyc.on || '' : '', placeholder: '5' },
      { key: 'cycOff', label: '每周期停药天数（自定义模式填）', type: 'number', value: cyc && cyc.mode !== 'daily' ? cyc.off || '' : '', placeholder: '23' },
      { key: 'autoLab', label: '自动创建"周期中期血象复查"提醒（第14天起随周期循环）', type: 'switch', value: !isEditArg },
      { type: 'head', label: '药品余量与预警（选填）' },
      { key: 'stockQty', label: '当前余量（按上面的剂量单位计）', type: 'number', step: '0.5', value: m.stock ? m.stock.qty : '', placeholder: '如还剩23片填23' },
      { key: 'stockMode', label: '余量预警模式', type: 'select', options: [{ v: 'none', t: '不启用' }, { v: 'auto', t: '按用量推算（剩余天数≤阈值时预警）' }, { v: 'days', t: '固定周期提醒（每N天提醒核对）' }], value: m.stock ? m.stock.mode || 'none' : 'none' },
      { key: 'stockDays', label: '预警阈值天数（剩余≤N天预警 / 每N天核对）', type: 'number', value: m.stock ? m.stock.days || 5 : 5 },
      { type: 'head', label: '备注' },
      { key: 'note', label: '注意事项', type: 'textarea', value: m.note, rows: 2, placeholder: '如：不可骤停；空腹服用' }
    ],
    onOpen: form => {
      const fs = form.querySelector('[name="freq"]'), ts = form.querySelector('[name="times"]');
      const ms = form.querySelector('[name="mode"]');
      const isPaused = () => !!ms && ms.value === 'pause';
      const isCycleMode = () => !!ms && ['daily', '5-23', '7-7', 'custom'].includes(ms.value);
      if (fs && ts) {
        const PRE = { 1: '08:00', 2: '08:00,20:00', 3: '08:00,13:00,20:00' };
        if (!ts.value && ms && ms.value !== 'none' && !isPaused()) ts.value = PRE[fs.value] || '';
        fs.addEventListener('change', () => { if (!isPaused() && ms.value !== 'none') ts.value = PRE[fs.value] || ''; });
      }
      const PAUSE_HIDE = ['freq', 'times'];
      const CYC_KEYS = ['cycStart', 'cycOn', 'cycOff', 'autoLab'];
      const syncVis = () => {
        const isP = isPaused();
        const isNone = ms && ms.value === 'none';
        const showCyc = isCycleMode();
        PAUSE_HIDE.forEach(k => {
          const el = form.querySelector('[name="' + k + '"]');
          if (!el) return;
          const box = el.closest('.fld') || el.closest('.fldswitch');
          if (box) box.style.display = (isP || isNone) ? 'none' : '';
        });
        CYC_KEYS.forEach(k => {
          const el = form.querySelector('[name="' + k + '"]');
          if (!el) return;
          const box = el.closest('.fld') || el.closest('.fldswitch');
          if (box) box.style.display = (!isP && showCyc) ? '' : 'none';
        });
        form.querySelectorAll('.fhead').forEach(h => {
          if (h.textContent.indexOf('周期设置') > -1) h.style.display = (!isP && showCyc) ? '' : 'none';
        });
        let tip = form.querySelector('#medPauseTip');
        if (isP && !tip) {
          tip = document.createElement('div');
          tip.id = 'medPauseTip';
          tip.style.cssText = 'background:var(--primary-soft);border-radius:11px;padding:10px 12px;font-size:.82rem;color:#134e4a;line-height:1.6;margin:0 16px 10px';
          tip.innerHTML = '⏸ <b>暂停使用</b>：保存后药品会归入<b>「已停用 / 暂停使用」列表</b>，期间<b>不进入每日打卡、不扣减余量、不计入服药依从率</b>。它与详情页的「停用」是同一状态；原周期设置会保留，恢复时把「用法 / 周期模式」改回原来的模式即可。';
          const mbox = ms && (ms.closest('.fld') || ms.closest('.fldswitch'));
          if (mbox) mbox.insertAdjacentElement('afterend', tip); else form.insertBefore(tip, form.firstChild);
        } else if (!isP && tip) tip.remove();
      };
      if (ms) { ms.addEventListener('change', syncVis); syncVis(); }
    },
    onSubmit: data => {
      const mode = data.mode || 'fixed';
      const times = (data.times || '').split(/[,，、\s]+/).map(x => x.trim()).filter(x => /^\d{1,2}:\d{2}$/.test(x)).map(x => x.padStart(5, '0'));
      if (mode !== 'none' && mode !== 'pause' && !times.length) { toast('请填写服药时刻，如 21:00（选"无固定日程"或"暂停使用"可留空）', 'warn'); return false; }
      const paused = mode === 'pause';
      let cycle = paused ? ((cyc && cyc.mode !== 'pause') ? cyc : null) : null;
      if (mode === 'daily') {
        if (data.cycStart) cycle = { mode: 'daily', start: data.cycStart };
      } else if (mode === '5-23') {
        if (!data.cycStart) { toast('请填写周期起始日期（第1次服药日）', 'warn'); return false; }
        cycle = { mode: '5-23', on: 5, off: 23, start: data.cycStart };
      } else if (mode === '7-7') {
        if (!data.cycStart) { toast('请填写周期起始日期（第1次服药日）', 'warn'); return false; }
        cycle = { mode: '7-7', on: 7, off: 7, start: data.cycStart };
      } else if (mode === 'custom') {
        if (!data.cycStart || !data.cycOn) { toast('自定义周期需填写起始日期和每周期服药天数', 'warn'); return false; }
        cycle = { mode: 'custom', on: +data.cycOn, off: +(data.cycOff || 0), start: data.cycStart };
      }
      const freq = +data.freq || 1, perDose = Math.max(0.25, parseFloat(data.perDose) || 1), doseUnit = data.doseUnit || '片';
      const stockQty = parseFloat(data.stockQty) || 0;
      const stMode = data.stockMode || 'none';
      const stock = (stMode !== 'none' || stockQty > 0) ? { qty: stockQty, mode: stMode, days: +data.stockDays || 5, since: (m.stock && m.stock.since) || todayStr() } : null;
      const obj = {
        id: isEdit ? m.id : uid(), name: data.name.trim(), strength: (data.strength || '').trim(),
        tagId: medTag(data.tag) ? data.tag : '',
        dose: '每次' + perDose + doseUnit, freq, perDose, doseUnit, selfpay: !!data.selfpay,
        times: mode === 'none' ? [] : times,
        purpose: data.purpose.trim(), cycle, note: data.note.trim(), active: !paused, stock,
        createdAt: (isEdit && m.createdAt) || todayStr()
      };
      if (paused) obj.pausedAt = (isEdit && m.pausedAt) || todayStr();
      if (cycle && data.autoLab) {
        const clen = cycle.mode === 'daily' ? 28 : (+cycle.on + (+(cycle.off || 0)));
        const anchor = addDays(cycle.start, 13);
        if (!S.dates.some(d => d.title === '周期中期血象复查（' + obj.name + '）' && d.date === anchor)) {
          S.dates.push({ id: uid(), title: '周期中期血象复查（' + obj.name + '）', date: anchor, repeat: 'cycle', cycleDays: String(clen), note: '化疗中期血常规：重点看中性粒细胞与血小板' });
        }
      }
      if (isEdit) { const i = S.meds.findIndex(x => x.id === m.id); if (i > -1) S.meds[i] = obj; }
      else S.meds.push(obj);
    }
  });
}
Actions.medNew = () => {
  openSheet('<div class="sheet-head"><b>添加药品</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' +
    '<p class="small muted" style="margin:0 0 8px">选择常用胶质瘤药品模板，或自定义：</p>' +
    MED_PRESETS.map((p, i) => '<div class="item" data-act="medPreset" data-i="' + i + '"><span class="ic">💊</span><div class="bd"><div class="tt">' + esc(p.name) + '</div>' + (p.note ? '<div class="sub">' + esc(p.note) + '</div>' : '') + '</div><span class="rt">›</span></div>').join('') +
    '<button class="btn ghost block" style="margin-top:8px" data-act="medCustom">✍️ 自定义药品</button></div>');
};
Actions.medPreset = el => {
  const p = MED_PRESETS[+el.dataset.i];
  closeModal();
  setTimeout(() => openMedForm({
    name: p.name.split('（')[0], strength: p.strength || '', perDose: p.perDose || 1, doseUnit: p.unit || '片',
    times: (p.times || '').split(',').filter(Boolean), purpose: p.name.match(/（(.+?)）/)?.[1] || '',
    note: p.note || '', cycle: p.cycle ? { mode: '5-23', on: 5, off: 23, start: '' } : null, tagId: medTag(p.tag) ? p.tag : ''
  }, p.cycle ? '5-23' : ((p.times || '').trim() ? 'fixed' : 'none')), 200);
};
Actions.medCustom = () => { closeModal(); setTimeout(() => openMedForm(null), 200); };

Actions.medTagFilter = el => { medTagSel = el.dataset.tag || ''; render({ keepScroll: true }); };
