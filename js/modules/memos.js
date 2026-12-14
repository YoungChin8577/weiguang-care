'use strict';
/* ============ 备忘录（分组 + 周期循环提醒 + 关联记录） ============ */
Routes.memos = { title: '备忘录', tab: 'records', back: true, render: renderMemos };
const MG = { f: '' };

function addPeriod(dateStr, n, unit) {
  if (unit === 'week') return addDays(dateStr, n * 7);
  if (unit === 'month') return addMonthsClamped(dateStr, n);
  return addDays(dateStr, n);
}
function memoNextInfo(m) {
  if (!m || m.repeat !== 'cycle' || !m.date || !(+m.cycleNum > 0) || !m.cycleUnit) return null;
  const t = todayStr(), num = +m.cycleNum;
  if (m.date >= t) return { next: m.date, round: 1 };
  if (m.cycleUnit === 'day' || m.cycleUnit === 'week') {
    const stepDays = m.cycleUnit === 'week' ? num * 7 : num;
    const k = Math.max(0, Math.ceil(daysBetween(m.date, t) / stepDays));
    return { next: addDays(m.date, k * stepDays), round: k + 1 };
  }
  /* 月循环：按步进查找（支持任意多年） */
  for (let k = 0; k < 1200; k++) {
    const d = addMonthsClamped(m.date, k * num);
    if (d >= t) return { next: d, round: k + 1 };
  }
  return null;
}
function memoNextDate(m) { const info = memoNextInfo(m); return info ? info.next : null; }
function memoRoundNo(m) { const info = memoNextInfo(m); return info ? info.round : null; }
function unitTxt(u) { return u === 'week' ? '周' : u === 'month' ? '月' : '天'; }
function memoRefTxt(m) {
  if (!m.ref) return '';
  return '<span class="tiny muted">' + (m.ref.kind === 'med' ? '💊 关联药品：' : '🏥 关联记录：') + esc(m.ref.name || '') + '</span>';
}

const TPL_CLINIC_QUESTIONS = '下次门诊要问的问题：\n1. 目前方案效果如何？下一步是什么？\n2. 副作用怎么预防和应对？\n3. 出现什么情况必须马上联系你们？\n4. 下次复查的时间和项目？\n5. 饮食/活动/用药还有什么要注意？';
function tplVisitPrep(title, dstr) {
  return '复查/就诊准备清单（' + (title || '复查') + ' ' + (dstr || '') + '）：\n□ 预约挂号（科室/医生/时间）\n□ 带社保卡、身份证、既往病历\n□ 带既往MRI光盘/胶片/报告（对比用）\n□ 用「病程 → 问诊小抄」导出近3次血象与在用药清单\n□ 确认是否需要空腹\n□ 医保/报销所需材料';
}

function renderMemos() {
  const groups = [...new Set(S.memos.map(x => (x.group || '').trim()).filter(Boolean))];
  let list = [...S.memos];
  if (MG.f === '_pin') list = list.filter(x => x.pinned);
  else if (MG.f) list = list.filter(x => (x.group || '').trim() === MG.f);
  list.sort((a, b) => ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)) ||
    ((memoNextDate(a) || '9999-99-99').localeCompare(memoNextDate(b) || '9999-99-99')) ||
    (b.date || '').localeCompare(a.date || ''));
  let html = card('📝 备忘',
    '<p class="small muted" style="margin:0 0 10px">可分组、可周期循环提醒（每N天/周/月，月末日期自动对齐），并可从药品、住院记录中一键创建关联备忘。</p>' +
    '<div class="rowgap"><button class="btn" data-act="memoNew">＋ 新建备忘</button><button class="btn ghost" data-act="memoTpl">📋 用模板：门诊问题清单</button></div>');
  if (groups.length || S.memos.some(x => x.pinned)) {
    html += chipBar('<span class="chip' + (MG.f === '' ? ' on' : '') + '" data-act="memoGroup" data-id="">全部(' + S.memos.length + ')</span>' +
      (S.memos.some(x => x.pinned) ? '<span class="chip' + (MG.f === '_pin' ? ' on' : '') + '" data-act="memoGroup" data-id="_pin">📌 置顶</span>' : '') +
      groups.map(g => '<span class="chip' + (MG.f === g ? ' on' : '') + '" data-act="memoGroup" data-id="' + esc(g) + '">' + esc(g) + '(' + S.memos.filter(x => (x.group || '').trim() === g).length + ')</span>').join(''),
      { key: 'memos.groups', collapse: true, style: 'margin-bottom:10px' });
  }
  html += list.length ? card('', list.map(x => {
    const next = memoNextDate(x), round = memoRoundNo(x);
    const rep = (x.repeat === 'cycle' && next) ? ' <span class="chip blue">🔄 每' + esc(x.cycleNum) + unitTxt(x.cycleUnit) + ' · 第' + round + '轮</span>' : '';
    const nxt = (x.repeat === 'cycle' && next) ? ' · 下次' + fmtDate(next) + '（' + daysText(next) + '）' : '';
    return '<div class="item" data-act="memoDetail" data-id="' + x.id + '">' +
      '<span class="ic">' + (x.pinned ? '📌' : x.repeat === 'cycle' ? '🔄' : '📝') + '</span><div class="bd"><div class="tt">' + esc(x.title) + rep + '</div>' +
      '<div class="sub">' + fmtDay(x.date) + nxt + ((x.images || []).length ? ' · 📎' + x.images.length : '') + (x.group ? ' · ' + esc(x.group) : '') + '</div>' +
      '<div class="sub">' + esc((x.content || '').replace(/\n/g, ' ').slice(0, 40)) + '</div>' + memoRefTxt(x) + '</div><span class="rt">›</span></div>';
  }).join('')) : card('', emptyBox('📝', MG.f ? '该分组下暂无备忘' : '还没有备忘', '<button class="btn mini" data-act="memoNew">＋ 新建</button>'));
  html += '<button class="fab" data-act="memoNew">＋</button>';
  return html;
}
Actions.memoGroup = el => { MG.f = el.dataset.id; render({ keepScroll: true }); };
Actions.memoNew = () => openMemoForm(null);
Actions.memoTpl = () => openMemoForm({ title: '下次门诊要问的问题', content: TPL_CLINIC_QUESTIONS, date: todayStr(), pinned: true, group: '医疗' });
function openMemoForm(x) {
  const isEdit = !!(x && x.id);
  x = x || {};
  openForm({
    title: isEdit ? '编辑备忘' : '新建备忘',
    fields: [
      { key: 'title', label: '标题', type: 'text', value: x.title, required: true, placeholder: '如：提交报销材料 / 2周后复查血象' },
      { key: 'group', label: '分组', type: 'text', value: x.group || '', placeholder: tagNames('memoGroups').join(' / ') + '，也可自定义', hint: '相同分组的备忘归在一起；常用分组在「我的 → 标签管理 → 备忘分组」维护' },
      { key: 'content', label: '内容', type: 'textarea', value: x.content || '', rows: 5, placeholder: '1. ...\n2. ...' },
      { key: 'date', label: '日期（循环事项=起始日）', type: 'date', value: x.date || todayStr() },
      { type: 'head', label: '周期循环提醒（选填）' },
      { key: 'repeat', label: '是否周期循环', type: 'select', options: [{ v: 'none', t: '不循环（单次备忘）' }, { v: 'cycle', t: '周期循环（自动倒数提醒并记录轮次）' }], value: x.repeat || 'none' },
      { key: 'cycleNum', label: '周期时长：每 ___（填数字）', type: 'number', value: x.cycleNum || '', placeholder: '如 2' },
      { key: 'cycleUnit', label: '周期单位', type: 'select', options: [{ v: 'day', t: '天' }, { v: 'week', t: '周' }, { v: 'month', t: '月' }], value: x.cycleUnit || 'day' },
      { key: 'pinned', label: '置顶', type: 'switch', value: x.pinned || false },
      { key: 'images', label: '照片/附件', type: 'images', value: x.images || [] }
    ],
    onSubmit: d => {
      if (d.repeat === 'cycle' && !(+d.cycleNum > 0)) { toast('周期循环需填写周期时长数字', 'warn'); return false; }
      const obj = {
        id: isEdit ? x.id : uid(), title: d.title.trim(), group: (d.group || '').trim(), content: d.content, date: d.date,
        repeat: d.repeat, cycleNum: d.repeat === 'cycle' ? d.cycleNum : '', cycleUnit: d.cycleUnit,
        pinned: d.pinned, images: d.images, ref: x.ref || null
      };
      if (isEdit) { const i = S.memos.findIndex(y => y.id === x.id); if (i > -1) S.memos[i] = obj; }
      else S.memos.push(obj);
      if (!isEdit && obj.repeat === 'cycle') setTimeout(() => toast('已创建，会显示在首页倒数提醒'), 400);
    }
  });
}
Actions.memoDetail = el => {
  const x = byId(S.memos, el.dataset.id);
  if (!x) return;
  const next = memoNextDate(x), round = memoRoundNo(x);
  let body = '<p class="small" style="white-space:pre-wrap;margin:0 0 10px">' + esc(x.content || '（无内容）') + '</p>';
  if ((x.images || []).length) body += imgStrip(x.images) + '<div style="height:8px"></div>';
  body += '<div class="tiny muted" style="margin-bottom:6px">' + esc(x.date || '') + (x.pinned ? ' · 📌已置顶' : '') + (x.group ? ' · 分组：' + esc(x.group) : '') + '</div>';
  if (x.repeat === 'cycle' && next) body += '<div class="alert tmz"><span class="em">🔄</span><div><b>周期循环：每' + esc(x.cycleNum) + unitTxt(x.cycleUnit) + '一轮，当前第' + round + '轮</b>下次：' + fmtDate(next) + ' ' + weekday(next) + '（' + daysText(next) + '），会显示在首页倒数提醒。</div></div>';
  if (x.ref) body += '<p style="margin:4px 0 0">' + memoRefTxt(x) + '</p>';
  body += '<div class="rowgap" style="margin-top:12px"><button class="btn ghost" data-act="memoPin" data-id="' + x.id + '">' + (x.pinned ? '取消置顶' : '📌 置顶') + '</button>' +
    '<button class="btn ghost" data-act="memoEdit" data-id="' + x.id + '">编辑</button>' +
    '<button class="btn plain" data-act="memoDel" data-id="' + x.id + '">删除</button></div>';
  openSheet('<div class="sheet-head"><b>' + esc(x.title) + '</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' + body + '</div>');
};
Actions.medMemo = el => {
  const m = byId(S.meds, el.dataset.id);
  if (!m) return;
  closeModal();
  setTimeout(() => openMemoForm({
    title: '药品备忘：' + m.name,
    content: '药品：' + m.name + (m.dose ? ' ' + m.dose : '') + '\n服药时间：' + ((m.times || []).join(' / ') || '按需') + (m.purpose ? '\n用途：' + m.purpose : '') + (m.note ? '\n注意：' + m.note : '') + '\n\n要记的事：',
    date: todayStr(), group: '医疗', ref: { kind: 'med', id: m.id, name: m.name } }), 220);
};
Actions.tlMemo = el => {
  const x = byId(S.timeline, el.dataset.id);
  if (!x) return;
  closeModal();
  setTimeout(() => openMemoForm({
    title: (x.type === '住院' ? '住院备忘：' : '诊疗备忘：') + x.title,
    content: '关联记录：' + (x.type || '') + '「' + x.title + '」' + x.date + (x.hospital ? ' · ' + x.hospital : '') + (x.content ? '\n' + x.content : '') + '\n\n要记的事：',
    date: todayStr(), group: '医疗', ref: { kind: 'timeline', id: x.id, name: x.title }
  }), 220);
};
Actions.memoPin = el => { const x = byId(S.memos, el.dataset.id); if (!x) return; x.pinned = !x.pinned; closeModal(); save(); render({ keepScroll: true }); };
Actions.memoEdit = el => { const x = byId(S.memos, el.dataset.id); if (!x) return; closeModal(); setTimeout(() => openMemoForm(x), 220); };
Actions.memoDel = el => { closeModal(); confirmSheet('确定删除该备忘吗？', () => { delById(S.memos, el.dataset.id); save(); render({ keepScroll: true }); toast('已删除'); }); };
