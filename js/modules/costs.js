'use strict';
/* ============ 花费台账（全周期 · 支持分类/阶段筛选 + 反向清理联动） ============ */
Routes.costs = { title: '花费台账', tab: 'records', back: true, render: renderCosts };
const CT = { cat: '', phase: '' };

function renderCosts() {
  const t = todayStr();
  let list = [...S.costs].sort((a, b) => b.date.localeCompare(a.date));
  if (CT.cat && !S.costs.some(x => x.cat === CT.cat)) CT.cat = '';
  if (CT.phase && !getPhase(CT.phase)) CT.phase = '';
  if (CT.cat) list = list.filter(x => x.cat === CT.cat);
  if (CT.phase) list = list.filter(x => x.phaseId === CT.phase);

  const total = S.costs.reduce((s, x) => s + (+x.amount || 0), 0);
  const month = S.costs.filter(x => monthOf(x.date) === monthOf(t)).reduce((s, x) => s + (+x.amount || 0), 0);
  const ap = activePhase();
  const phCost = ap ? S.costs.filter(x => x.phaseId === ap.id).reduce((s, x) => s + (+x.amount || 0), 0) : 0;
  let html = '';
  html += '<div class="stat3"><div class="s"><div class="n">¥' + total.toLocaleString() + '</div><div class="l">累计总花费</div></div>' +
    '<div class="s"><div class="n">¥' + month.toLocaleString() + '</div><div class="l">本月花费</div></div>' +
    '<div class="s"><div class="n">¥' + phCost.toLocaleString() + '</div><div class="l">' + (ap ? esc(ap.name).slice(0, 6) : '当前阶段') + '</div></div></div>';

  /* 分类统计 */
  const byCat = {};
  S.costs.forEach(x => { byCat[x.cat || '其他'] = (byCat[x.cat || '其他'] || 0) + (+x.amount || 0); });
  const cats = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
  if (cats.length) {
    html += card('📊 按分类统计', svgBarChart(cats.map(c => ({ label: c, value: byCat[c] }))));
  }
  /* 阶段统计 */
  const byPhase = {};
  S.costs.forEach(x => { const p = getPhase(x.phaseId); const nm = p ? p.name : '未分类'; byPhase[nm] = (byPhase[nm] || 0) + (+x.amount || 0); });
  const phs = Object.keys(byPhase).sort((a, b) => byPhase[b] - byPhase[a]);
  if (phs.length > 1) html += card('🗂 按阶段统计', phs.map(p => '<div class="spread" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="small">' + esc(p) + '</span><b>¥' + byPhase[p].toLocaleString() + '</b></div>').join('') + '<p class="tiny muted" style="margin:8px 0 0">报销/理赔时可在"我的→数据管理"导出CSV。</p>');

  /* 筛选条（启用 CT.cat 与 CT.phase） */
  if (cats.length > 1) {
    html += chipBar('<span class="chip' + (CT.cat === '' ? ' on' : '') + '" data-act="costFilterCat" data-v="">全部分类</span>' +
      cats.map(c => '<span class="chip' + (CT.cat === c ? ' on' : '') + '" data-act="costFilterCat" data-v="' + esc(c) + '">' + esc(c) + '</span>').join(''),
      { key: 'costs.cats', collapse: true, style: 'margin-bottom:8px' });
  }
  if (S.phases.length) {
    html += chipBar('<span class="chip' + (CT.phase === '' ? ' on' : '') + '" data-act="costFilterPhase" data-v="">全部阶段</span>' +
      S.phases.filter(p => S.costs.some(c => c.phaseId === p.id)).map(p => '<span class="chip' + (CT.phase === p.id ? ' on' : '') + '" data-act="costFilterPhase" data-v="' + p.id + '"><span class="dot" style="background:' + (p.color || '#0e7c6b') + '"></span>' + esc(p.name) + '</span>').join(''),
      { key: 'costs.phases', collapse: true, style: 'margin-bottom:8px' });
  }

  const filteredSum = list.reduce((s, x) => s + (+x.amount || 0), 0);
  html += '<div class="sec-title">支出明细（' + list.length + ((CT.cat || CT.phase) ? '笔 · ¥' + filteredSum.toLocaleString() : '') + '）<span class="more"><span class="card-a link" data-act="costCsv">导出CSV</span></span></div>';
  html += list.length ? card('', list.map(x => {
    const inv = (x.images || []).length;
    const subN = (x.sub || []).length;
    const linked = x.tlId && byId(S.timeline, x.tlId);
    return '<div class="item" data-act="costDetail" data-id="' + x.id + '">' +
      '<span class="ic">' + ({ 治疗费: '🏥', 手术费: '🔪', 放射治疗费: '☢️', 化疗药费: '🧪', 药品费: '💊', 检查检验费: '🩻', 床位费: '🛏️', 护工费: '👩‍⚕️', 医材耗材费: '🩹', 餐食费: '🍚', 营养保健品: '🥛', 交通食宿: '🚗', 康复护理: '💪', 其他: '💰' }[x.cat] || '💰') + '</span>' +
      '<div class="bd"><div class="tt">' + esc(x.cat) + ' <b style="color:var(--primary)">¥' + (+x.amount).toLocaleString() + '</b></div>' +
      '<div class="sub">' + fmtDay(x.date) + (x.note ? ' · ' + esc(x.note) : '') + (inv ? ' · 🧾 发票' + inv + '张' : '') + (subN ? ' · 🧮 ' + subN + '笔子费用' : '') + (linked ? ' · 🔗 ' + esc(linked.title.slice(0, 12)) : '') + '</div>' + phaseTag(x.phaseId) + '</div><span class="rt">›</span></div>';
  }).join('')) : card('', emptyBox('💰', (CT.cat || CT.phase) ? '当前筛选下没有花费记录' : '记录第一笔花费（治疗费/床位费/护工费/医材费…），可拍发票留存', '<button class="btn mini" data-act="costNew">＋ 记一笔</button>'));
  html += '<button class="fab" data-act="costNew">＋</button>';
  return html;
}
Actions.costFilterCat = el => { CT.cat = el.dataset.v || ''; render({ keepScroll: true }); };
Actions.costFilterPhase = el => { CT.phase = el.dataset.v || ''; render({ keepScroll: true }); };
Actions.costNew = () => openCostForm(null);
function openCostForm(x) {
  const isEdit = !!x;
  x = x || {};
  openForm({
    title: isEdit ? '编辑支出' : '记一笔花费',
    fields: [
      { key: 'date', label: '日期', type: 'date', value: x.date || todayStr(), required: true },
      { key: 'cat', label: '分类', type: 'select', options: tagOptions('costCats', x.cat), value: x.cat || (tagNames('costCats')[0] || '其他'), hint: '分类可自定义：「我的 → 标签管理 → 花费分类」' },
      { key: 'amount', label: '金额（元）', type: 'number', value: x.amount, required: true, step: '0.01' },
      { key: 'phaseId', label: '所属治疗阶段', type: 'select', options: phaseOptions(), value: x.phaseId || (activePhase() || {}).id || '' },
      { key: 'tlId', label: '关联住院/门诊记录', type: 'select', options: [{ v: '', t: '不关联' }].concat([...S.timeline].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(t => ({ v: t.id, t: fmtDay(t.date) + ' ' + t.title }))), value: x.tlId || '' },
      { type: 'hint', label: '💡 金额可先填估算值；保存后在详情里可添加多笔<b>子费用</b>（如护工费按周记、餐食费、耗材费），总金额自动汇总。' },
      { key: 'note', label: '备注', type: 'text', value: x.note || '', placeholder: '如：第2周期化疗药 / 护工费周结' },
      { key: 'images', label: '发票/收据照片', type: 'images', value: x.images || [] }
    ],
    onSubmit: d => {
      const obj = { id: isEdit ? x.id : uid(), date: d.date, cat: d.cat, amount: parseFloat(d.amount) || 0, phaseId: d.phaseId, note: d.note.trim(), images: d.images, tlId: d.tlId || '', sub: x.sub || [] };
      if (isEdit) { const i = S.costs.findIndex(y => y.id === x.id); if (i > -1) S.costs[i] = obj; }
      else S.costs.push(obj);
    }
  });
}
Actions.costDetail = el => costDetailSheet(el.dataset.id);
function costDetailSheet(id) {
  const x = byId(S.costs, id);
  if (!x) return;
  const tl = x.tlId ? byId(S.timeline, x.tlId) : null;
  const subs = x.sub || [];
  const subSum = subs.reduce((s, s2) => s + (+s2.amount || 0), 0);
  let body = '<div class="tb-wrap"><table class="tb"><tr><th style="width:30%">日期</th><td>' + esc(x.date) + '</td></tr>' +
    '<tr><th>分类</th><td>' + esc(x.cat) + '</td></tr><tr><th>金额</th><td><b style="color:var(--primary);font-size:1.1rem">¥' + (+x.amount).toLocaleString() + '</b></td></tr>' +
    (getPhase(x.phaseId) ? '<tr><th>阶段</th><td>' + phaseTag(x.phaseId) + '</td></tr>' : '') +
    (tl ? '<tr><th>关联记录</th><td><span class="card-a link" data-act="costJumpTl" data-id="' + tl.id + '">🏥 ' + esc(tl.title) + '（' + fmtDay(tl.date) + '）›</span></td></tr>' : '') +
    (x.note ? '<tr><th>备注</th><td>' + esc(x.note) + '</td></tr>' : '') + '</table></div>';
  body += '<div class="fhead" style="margin-left:0">🧮 子费用明细（多次记录 · 自动汇总）</div>';
  if (!subs.length) body += '<p class="small muted">暂无子费用。一笔大花费可拆成护工费、餐食费、耗材费等多笔，随记随加，总金额自动更新。</p>';
  else {
    body += '<div class="tb-wrap"><table class="tb"><tr><th>日期</th><th>类型</th><th>说明</th><th>金额</th><th></th></tr>' + subs.map(sb =>
      '<tr><td>' + esc(sb.date || '') + '</td><td><span class="chip blue">' + esc(sb.cat || '其他') + '</span></td><td>' + esc(sb.label || '') + (sb.note ? '<div class="tiny muted">' + esc(sb.note) + '</div>' : '') + '</td>' +
      '<td class="num">¥' + (+sb.amount || 0).toLocaleString() + '</td>' +
      '<td><span class="rowgap"><button class="chip" data-act="costSubEdit" data-id="' + x.id + '" data-sid="' + sb.id + '">改</button><button class="chip" data-act="costSubDel" data-id="' + x.id + '" data-sid="' + sb.id + '">删</button></span></td></tr>').join('') +
      '<tr><th colspan="3">合计（自动计入总花费）</th><th class="num">¥' + subSum.toLocaleString() + '</th><th></th></tr></table></div>';
    if (Math.abs(subSum - (+x.amount)) > 0.01) body += '<p class="tiny muted">⚠️ 子费用合计 ¥' + subSum.toLocaleString() + ' 与当前金额 ¥' + (+x.amount).toLocaleString() + ' 不一致；添加/修改子费用时会自动按合计更新。</p>';
  }
  body += '<div class="rowgap" style="margin:8px 0 0"><button class="btn ghost mini" data-act="costSubNew" data-id="' + x.id + '">＋ 添加子费用</button></div>';
  if ((x.images || []).length) body += '<div class="fhead" style="margin-left:0">🧾 发票/收据</div>' + imgStrip(x.images);
  body += '<div class="rowgap" style="margin-top:12px"><button class="btn ghost" data-act="costEdit" data-id="' + x.id + '">编辑</button><button class="btn plain" data-act="costDel" data-id="' + x.id + '">删除</button></div>';
  openSheet('<div class="sheet-head"><b>支出详情</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' + body + '</div>');
}
function costSubForm(costId, sub) {
  const x = byId(S.costs, costId);
  if (!x) return;
  const isEdit = !!sub;
  sub = sub || {};
  openForm({ title: isEdit ? '编辑子费用' : '添加子费用', fields: [
    { key: 'date', label: '日期', type: 'date', value: sub.date || todayStr(), required: true },
    { key: 'cat', label: '子费用类型', type: 'select', options: tagOptions('subCats', sub.cat), value: sub.cat || (tagNames('subCats')[0] || '其他'), hint: '护工费=聘请的照护人员；护理费=医院护理服务' },
    { key: 'label', label: '说明（选填，如：第2周 / 张阿姨）', type: 'text', value: sub.label || '' },
    { key: 'amount', label: '金额（元）', type: 'number', required: true, value: sub.amount },
    { key: 'note', label: '备注', type: 'text', value: sub.note || '' }
  ], onSubmit: d => {
    x.sub = x.sub || [];
    const obj = { id: isEdit ? sub.id : uid(), date: d.date, cat: d.cat, label: (d.label || '').trim() || d.cat, amount: parseFloat(d.amount) || 0, note: (d.note || '').trim() };
    if (isEdit) { const i = x.sub.findIndex(s2 => s2.id === sub.id); if (i > -1) x.sub[i] = obj; }
    else x.sub.push(obj);
    x.amount = x.sub.reduce((s, s2) => s + (+s2.amount || 0), 0);
    setTimeout(() => { try { costDetailSheet(x.id); } catch (_) { } }, 260);
  } });
}
Actions.costSubNew = el => costSubForm(el.dataset.id, null);
Actions.costSubEdit = el => {
  const x = byId(S.costs, el.dataset.id);
  const sb = x && (x.sub || []).find(s2 => s2.id === el.dataset.sid);
  if (sb) { closeModal(); setTimeout(() => costSubForm(el.dataset.id, sb), 220); }
};
Actions.costSubDel = el => {
  const x = byId(S.costs, el.dataset.id);
  if (!x) return;
  confirmSheet('删除该笔子费用？总金额将自动更新。', () => {
    x.sub = (x.sub || []).filter(s2 => s2.id !== el.dataset.sid);
    x.amount = x.sub.reduce((s, s2) => s + (+s2.amount || 0), 0);
    save(); costDetailSheet(x.id); toast('已删除，总金额已更新');
  });
};
Actions.costJumpTl = el => {
  const t = byId(S.timeline, el.dataset.id);
  if (!t) return;
  closeModal();
  setTimeout(() => tlDetailSheet(t.id), 220);
};
Actions.costEdit = el => { const x = byId(S.costs, el.dataset.id); if (!x) return; closeModal(); setTimeout(() => openCostForm(x), 200); };
Actions.costDel = el => {
  closeModal();
  confirmSheet('确定删除这笔支出吗？', () => {
    const id = el.dataset.id;
    const c = byId(S.costs, id);
    if (c && c.tlId) {
      const tl = byId(S.timeline, c.tlId);
      if (tl) {
        if (tl.costLinked === id) { tl.costLinked = ''; tl.costSelf = 0; }
        (tl.costItems || []).forEach(ci => { if (ci.cid === id) { ci.cid = ''; ci.amount = 0; } });
      }
    }
    delById(S.costs, id);
    save(); render({ keepScroll: true }); toast('已删除');
  });
};
Actions.costCsv = () => {
  const rows = [['日期', '分类', '金额(元)', '治疗阶段', '关联住院/门诊', '子费用笔数', '备注']];
  [...S.costs].sort((a, b) => a.date.localeCompare(b.date)).forEach(x => {
    const p = getPhase(x.phaseId);
    const tl = x.tlId ? byId(S.timeline, x.tlId) : null;
    rows.push([x.date, x.cat, x.amount, p ? p.name : '', tl ? tl.title : '', (x.sub || []).length, x.note || '']);
  });
  if (rows.length === 1) { toast('暂无数据', 'warn'); return; }
  const total = S.costs.reduce((s, x) => s + (+x.amount || 0), 0);
  rows.push([], ['合计', '', total, '', '']);
  downloadFile('花费台账-' + todayStr() + '.csv', toCsv(rows), 'text/csv');
};
