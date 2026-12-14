'use strict';
/* ============ 重要日期（循环倒数 · 修复月末溢出） ============ */
Routes.dates = { title: '重要日期', tab: 'records', back: true, render: renderDates };

function nextOccurDate(d) {
  if (!d || !d.date) return null;
  const t = todayStr();
  const rp = d.repeat || 'none';
  if (rp === 'none') return d.date;
  if (rp === 'yearly') {
    const ty = +t.slice(0, 4), sy = +d.date.slice(0, 4);
    let cand = addMonthsClamped(d.date, (ty - sy) * 12);
    if (cand < t) cand = addMonthsClamped(d.date, (ty - sy + 1) * 12);
    return cand;
  }
  if (rp === 'monthly') {
    const ty = +t.slice(0, 4), tm = +t.slice(5, 7);
    const sy = +d.date.slice(0, 4), sm = +d.date.slice(5, 7);
    const diffM = Math.max(0, (ty - sy) * 12 + (tm - sm));
    let cand = addMonthsClamped(d.date, diffM);
    if (cand < t) cand = addMonthsClamped(d.date, diffM + 1);
    return cand;
  }
  if (rp === 'cycle') {
    const cd = Math.max(1, +d.cycleDays || 28);
    const el = daysBetween(d.date, t);
    const k = Math.max(0, Math.ceil(el / cd));
    return addDays(d.date, k * cd);
  }
  return d.date;
}

function renderDates() {
  const t = todayStr();
  const list = S.dates.map(d => ({ ...d, _n: nextOccurDate(d) }))
    .sort((a, b) => (daysBetween(t, a._n || t)) - (daysBetween(t, b._n || t)));
  let html = card('⏰ 重要日期节点',
    '<p class="small muted" style="margin:0 0 10px">复查日、化疗周期开始日、手术关键时间窗、生日、缴费日…支持每年/每月/每N天循环倒数。</p>' +
    '<div class="rowgap"><button class="btn" data-act="dateNew">＋ 添加日期</button><button class="btn ghost" data-act="datePrep">📋 生成复查准备清单</button></div>');
  html += list.length ? list.map(x => {
    const left = daysBetween(t, x._n || t);
    const urgent = left >= 0 && left <= 3;
    const soon = left >= 0 && left <= 7;
    const rpTxt = { none: '', yearly: '🔁 每年', monthly: '🔁 每月', cycle: '🔁 每' + (x.cycleDays || 28) + '天' }[x.repeat || 'none'] || '';
    const big = left === 0 ? '就是今天！' : left > 0 ? '还有 ' + left + ' 天' : '已过 ' + (-left) + ' 天';
    const nxt = (x.repeat && x.repeat !== 'none') ? '下次：' + fmtDate(x._n) : fmtDate(x.date);
    return card('<span class="dot" style="background:' + (urgent ? 'var(--danger)' : soon ? 'var(--accent)' : 'var(--primary)') + '"></span>' + esc(x.title) + (rpTxt ? ' <span class="tiny muted">' + rpTxt + '</span>' : ''),
      '<div class="spread"><div><span style="font-size:1.35rem;font-weight:800;color:' + (urgent ? 'var(--danger)' : soon ? '#b45309' : 'var(--primary)') + '">' + big + '</span>' +
      '<div class="small muted" style="margin-top:2px">' + nxt + '</div></div>' +
      '<div class="rowgap"><button class="btn ghost mini" data-act="dateEdit" data-id="' + x.id + '">编辑</button><button class="btn plain mini" data-act="dateDel" data-id="' + x.id + '">删除</button></div></div>' +
      (x.note ? '<div class="small" style="margin-top:6px">📌 ' + esc(x.note) + '</div>' : ''));
  }).join('') : card('', emptyBox('⏰', '添加复查日、化疗周期日等重要节点', '<button class="btn mini" data-act="dateNew">＋ 添加</button>'));
  return html;
}
Actions.dateNew = () => openDateForm(null);
Actions.datePrep = () => {
  const t = todayStr();
  const up = S.dates.map(d => ({ ...d, _n: nextOccurDate(d) }))
    .filter(d => d._n && d._n >= t).sort((a, b) => a._n.localeCompare(b._n))[0];
  openMemoForm({ title: '复查准备清单' + (up ? '：' + up.title : ''), content: tplVisitPrep(up ? up.title : '', up ? fmtDate(up._n) : ''), date: t, pinned: true, group: '医疗' });
};
function openDateForm(x) {
  const isEdit = !!x;
  x = x || {};
  openForm({
    title: isEdit ? '编辑日期' : '添加重要日期',
    fields: [
      { key: 'title', label: '名称', type: 'text', value: x.title, required: true, placeholder: '如：增强MRI复查 / 化疗第3周期开始' },
      { key: 'date', label: '日期', type: 'date', value: x.date || todayStr(), required: true },
      { key: 'repeat', label: '循环方式', type: 'select', options: [{ v: 'none', t: '不循环（单次）' }, { v: 'yearly', t: '每年循环（生日/缴费）' }, { v: 'monthly', t: '每月循环' }, { v: 'cycle', t: '每N天循环（化疗周期）' }], value: x.repeat || 'none' },
      { key: 'cycleDays', label: '循环天数（选"每N天循环"时填写）', type: 'number', value: x.cycleDays || '', placeholder: '28' },
      { key: 'note', label: '备注', type: 'textarea', value: x.note || '', rows: 2, placeholder: '如：空腹、带既往光盘、挂王主任号' }
    ],
    onSubmit: d => {
      const obj = { id: isEdit ? x.id : uid(), title: d.title.trim(), date: d.date, repeat: d.repeat, cycleDays: d.cycleDays, note: d.note };
      if (isEdit) { const i = S.dates.findIndex(y => y.id === x.id); if (i > -1) S.dates[i] = obj; }
      else S.dates.push(obj);
    }
  });
}
Actions.dateEdit = el => openDateForm(byId(S.dates, el.dataset.id));
Actions.dateDel = el => {
  confirmSheet('确定删除该日期提醒吗？', () => { delById(S.dates, el.dataset.id); save(); render({ keepScroll: true }); toast('已删除'); });
};
