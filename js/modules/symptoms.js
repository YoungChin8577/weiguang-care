'use strict';
/* ============ 症状记录（20类专病症状 + 即时分级处置卡 + 跨模块红旗联动） ============ */
Routes.symptoms = { title: '症状记录', tab: 'records', back: true, render: renderSymptoms };
const SYM = { filter: '' };
const SEV_TXT = { 1: '很轻', 2: '轻', 3: '中等', 4: '较重', 5: '严重' };

function renderSymptoms() {
  let list = [...S.symptoms].sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (b.time || '')));
  if (SYM.filter) list = list.filter(x => x.type === SYM.filter);
  const used = [];
  for (const p of SYMPTOM_PRESETS) if (S.symptoms.some(x => x.type === p.id)) used.push(p);
  let html = '';
  html += card('⚡ 快速记录症状',
    '<p class="small muted" style="margin:0 0 10px">覆盖20类胶质瘤高发症状：保存后自动弹出应对指南、急诊红线与用药/化验联动警示。</p>' +
    chipBar(SYMPTOM_PRESETS.map(p => '<span class="chip" data-act="symPreset" data-id="' + p.id + '">' + p.icon + ' ' + esc(p.name) + '</span>').join(''),
      { key: 'sym.presets', collapse: true }));
  if (used.length > 1) {
    html += chipBar('<span class="chip' + (SYM.filter === '' ? ' on' : '') + '" data-act="symFilter" data-id="">全部</span>' +
      used.map(p => '<span class="chip' + (SYM.filter === p.id ? ' on' : '') + '" data-act="symFilter" data-id="' + p.id + '">' + p.icon + ' ' + esc(p.name) + '</span>').join(''),
      { key: 'sym.filter', collapse: true, style: 'margin-bottom:10px' });
  }
  /* 严重度趋势：自动找首个 ≥2 条评分记录的症状（筛选时优先当前筛选） */
  const trendType = SYM.filter || (used.find(u => S.symptoms.filter(x => x.type === u.id && x.sev).length >= 2) || {}).id;
  const tt = trendType ? S.symptoms.filter(x => x.type === trendType && x.sev).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))) : [];
  if (tt.length >= 2) {
    const pr = SYMPTOM_PRESETS.find(p => p.id === trendType) || { name: trendType };
    html += card('📈 严重度变化 · ' + esc(pr.name),
      svgLineChart(tt.map(x => ({ x: fmtDay(x.date), y: x.sev, level: x.sev >= 4 ? 'danger' : x.sev === 3 ? 'warn' : 'ok' })), { lo: 1, hi: 5 }) +
      '<p class="tiny muted" style="margin:4px 0 0">1=很轻 … 5=严重。持续加重请及时复诊。</p>');
  }
  html += '<div class="sec-title">记录（' + list.length + '）<span class="more"><span class="card-a link" data-act="symGoGuide">症状处置速查 ›</span></span></div>';
  html += list.length ? card('', list.map(x => {
    const pr = SYMPTOM_PRESETS.find(p => p.id === x.type) || { icon: '✍️', name: x.type || '症状' };
    const sev = x.sev ? '●'.repeat(x.sev) + '○'.repeat(5 - x.sev) : '';
    return '<div class="item" data-act="symDetail" data-id="' + x.id + '">' +
      '<span class="ic">' + pr.icon + '</span><div class="bd"><div class="tt">' + esc(pr.name) +
      (sev ? '<span class="tiny ' + (x.sev >= 4 ? 'st-danger' : x.sev === 3 ? 'st-warn' : 'st-ok') + '">' + sev + '</span>' : '') +
      (x.resolved ? '<span class="chip green">已恢复</span>' : '') + '</div>' +
      '<div class="sub">' + fmtDay(x.date) + ' ' + (x.time || '') + ' · ' + esc((x.desc || '').slice(0, 40)) + ((x.recovery || []).length ? ' · 🌱恢复' + x.recovery.length + '条' : '') + '</div>' + phaseTag(x.phaseId) + '</div><span class="rt">›</span></div>';
  }).join('')) : card('', emptyBox('⚡', '点击上方症状标签快速记录', ''));
  return html;
}
Actions.symGoGuide = () => { KBQ.tab = 'symptoms'; go('knowledge'); };
Actions.symFilter = el => { SYM.filter = el.dataset.id; render({ keepScroll: true }); };
Actions.symPreset = el => {
  const pr = SYMPTOM_PRESETS.find(p => p.id === el.dataset.id);
  if (!pr) return;
  openSymForm(pr, null, null);
};
Actions.symNew = () => {
  const used = SYMPTOM_PRESETS.filter(p => S.symptoms.some(x => x.type === p.id));
  const rest = SYMPTOM_PRESETS.filter(p => !used.includes(p));
  const order = used.concat(rest);
  openSheet('<div class="sheet-head"><b>⚡ 记录哪个症状（20类）</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' +
    '<p class="small muted" style="margin:0 0 8px">点一项即进入专属表单，保存后自动显示分级处理建议与急诊红线。</p>' +
    order.map(p => {
      const fields = (p.fields || []).filter(f => f.type !== 'switch');
      const sub = fields.slice(0, 3).map(f => f.label).join(' · ') || '自由描述';
      return '<div class="item" data-act="symPreset" data-id="' + p.id + '"><span class="ic">' + p.icon + '</span>' +
        '<div class="bd"><div class="tt">' + esc(p.name) + '</div><div class="sub">' + esc(sub) + '</div></div><span class="rt">›</span></div>';
    }).join('') + '</div>');
};
function openSymForm(pr, editId, rec) {
  rec = rec || {};
  const data = rec.data || {};
  const fields = [{ type: 'head', label: pr.icon + ' ' + pr.name + ' · 情况描述' }];
  for (const f of pr.fields) {
    fields.push({ key: 'd_' + f.key, label: f.label, type: f.type === 'switch' ? 'switch' : f.type, options: f.options, value: f.type === 'switch' ? !!data[f.key] : (data[f.key] || ''), hint: f.hint, placeholder: f.placeholder });
  }
  fields.push(
    { type: 'head', label: '时间与记录' },
    { key: 'date', label: '日期', type: 'date', value: rec.date || todayStr(), required: true },
    { key: 'time', label: '时间', type: 'time', value: rec.time || nowTime() },
    { key: 'sev', label: '严重程度', type: 'select', options: [{ v: '', t: '不评分' }, { v: '1', t: '1 很轻' }, { v: '2', t: '2 轻' }, { v: '3', t: '3 中等' }, { v: '4', t: '4 较重' }, { v: '5', t: '5 严重' }], value: rec.sev || '' },
    { key: 'desc', label: '详细描述', type: 'textarea', value: rec.desc || '', placeholder: '发生了什么、持续多久、有何诱因' },
    { key: 'action', label: '当时的处理', type: 'textarea', value: rec.action || '', placeholder: '用了什么药、是否就医、医生怎么说' },
    { key: 'phaseId', label: '所属治疗阶段', type: 'select', options: phaseOptions(), value: rec.phaseId || (activePhase() || {}).id || '' },
    { key: 'images', label: '相关照片（如伤口、皮疹、肿胀对比）', type: 'images', value: rec.images || [] }
  );
  openForm({
    title: (editId ? '编辑' : '记录') + pr.name, fields,
    onSubmit: d => {
      const dd = {};
      for (const f of pr.fields) dd[f.key] = d['d_' + f.key];
      const obj = {
        id: editId || uid(), type: pr.id, date: d.date, time: d.time, sev: d.sev ? +d.sev : null,
        data: dd, desc: d.desc, action: d.action, phaseId: d.phaseId, images: d.images,
        recovery: rec.recovery || [], resolved: rec.resolved || false
      };
      if (editId) { const i = S.symptoms.findIndex(x => x.id === editId); if (i > -1) S.symptoms[i] = obj; }
      else S.symptoms.push(obj);
      if (obj.sev >= 4) toast('已记录。症状较重请及时联系医生', 'warn');
      else toast('已记录，为您生成针对性处置参考');
      if (!editId) setTimeout(() => { try { renderSymDetail(obj.id); } catch (_) { } }, 420);
    }
  });
}
Actions.symDetail = el => renderSymDetail(el.dataset.id);
function renderSymDetail(id) {
  const x = byId(S.symptoms, id);
  if (!x) return;
  const pr = SYMPTOM_PRESETS.find(p => p.id === x.type) || { icon: '✍️', name: x.type || '症状', fields: [] };
  const an = analyzeSymptom(x);
  let body = '<div class="small muted" style="margin-bottom:8px">' + esc(x.date) + ' ' + (x.time || '') + (x.sev ? ' · 严重度 ' + x.sev + '（' + SEV_TXT[x.sev] + '）' : '') + (x.resolved ? ' · <span class="chip green">已恢复</span>' : ' · <span class="chip amber">追踪中</span>') + '</div>';
  /* 跨模块联动红警 */
  an.alerts.forEach(a => {
    body += '<div class="alert ' + a.level + '"><span class="em">' + (a.level === 'danger' ? '🚨' : a.level === 'warn' ? '⚠️' : '💡') + '</span><div><b>' + esc(a.title) + '</b>' + esc(a.advice) + '</div></div>';
  });
  if (pr.fields.length) {
    body += '<table class="tb">' + pr.fields.map(f => {
      const v = (x.data || {})[f.key];
      if (v == null || v === '') return '';
      return '<tr><th style="width:40%">' + esc(f.label) + '</th><td>' + (v === true ? '是' : v === false ? '否' : esc(v)) + '</td></tr>';
    }).join('') + '</table>';
  }
  if (x.desc) body += '<p class="small" style="margin:10px 0 0">📝 ' + esc(x.desc).replace(/\n/g, '<br>') + '</p>';
  if (x.action) body += '<p class="small" style="margin:8px 0 0">💊 <b>处理：</b>' + esc(x.action).replace(/\n/g, '<br>') + '</p>';
  if ((x.recovery || []).length) {
    body += '<div class="fhead" style="margin-left:0">🌱 恢复记录</div>' + x.recovery.map(r => '<div class="alert info"><span class="em">🌱</span><div><b>' + esc(r.date) + '</b>' + esc(r.note) + '</div></div>').join('');
  }
  /* 即时分级处置卡 */
  if (an.guide) {
    const g = an.guide;
    body += '<div class="fhead" style="margin-left:0">🩺 应对与就医参考（' + esc(g.name) + '）</div>' +
      '<div class="triage-card">' +
      '<div class="alert danger" style="margin:0 0 6px"><span class="em">🚨</span><div><b>立即就医红线：</b>' + esc(g.redFlags) + '</div></div>' +
      '<div class="triage-row">🏠 <b>居家护理：</b>' + esc(g.homeCare) + '</div>' +
      '<div class="triage-row" style="color:var(--warn)">⛔ <b>不要这样做：</b>' + esc(g.donts) + '</div>' +
      '<div class="triage-row">💊 <b>对症原则（遵医嘱）：</b>' + esc(g.principles) + '</div>' +
      '<div class="triage-row muted">💬 <b>告诉医生：</b>' + esc(g.tellDoctor) + '</div>' +
      '</div><p class="tiny muted">' + esc(DISCLAIMER) + '</p>';
  }
  body += '<div class="rowgap" style="margin-top:12px">' +
    '<button class="btn" data-act="symRecover" data-id="' + x.id + '">🌱 记恢复情况</button>' +
    (x.resolved ? '' : '<button class="btn ghost" data-act="symResolve" data-id="' + x.id + '">标记已恢复</button>') + '</div>' +
    '<div class="rowgap" style="margin-top:8px"><button class="btn ghost" data-act="symEdit" data-id="' + x.id + '">编辑</button>' +
    '<button class="btn plain" data-act="symDel" data-id="' + x.id + '">删除</button></div>';
  if ((x.images || []).length) body += '<div style="margin-top:10px">' + imgStrip(x.images) + '</div>';
  openSheet('<div class="sheet-head"><b>' + pr.icon + ' ' + esc(pr.name) + '</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' + body + '</div>');
}
Actions.symRecover = el => {
  const id = el.dataset.id;
  openForm({
    title: '🌱 记录恢复情况',
    fields: [
      { key: 'date', label: '日期', type: 'date', value: todayStr(), required: true },
      { key: 'note', label: '恢复情况', type: 'textarea', required: true, placeholder: '如：未再发作，复查脑电正常' },
      { key: 'resolved', label: '该症状已完全恢复', type: 'switch', value: true }
    ],
    onSubmit: d => {
      const x = byId(S.symptoms, id);
      if (!x) return;
      x.recovery = x.recovery || [];
      x.recovery.push({ date: d.date, note: d.note });
      if (d.resolved) x.resolved = true;
    }
  });
};
Actions.symResolve = el => {
  const x = byId(S.symptoms, el.dataset.id);
  if (!x) return;
  x.resolved = true;
  if (!(x.recovery || []).length) x.recovery = [{ date: todayStr(), note: '症状消失' }];
  closeModal(); save(); render({ keepScroll: true }); toast('已标记恢复 🌱');
};
Actions.symEdit = el => {
  const x = byId(S.symptoms, el.dataset.id);
  if (!x) return;
  const pr = SYMPTOM_PRESETS.find(p => p.id === x.type) || SYMPTOM_PRESETS[SYMPTOM_PRESETS.length - 1];
  closeModal();
  setTimeout(() => openSymForm(pr, x.id, x), 200);
};
Actions.symDel = el => {
  closeModal();
  confirmSheet('确定删除这条症状记录吗？', () => { delById(S.symptoms, el.dataset.id); save(); render({ keepScroll: true }); toast('已删除'); });
};
