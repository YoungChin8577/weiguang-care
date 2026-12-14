'use strict';
/* ============ 病程（原记录归口页 + 全局搜索 + 一键复诊小抄） ============ */
Routes.records = { title: '病程', tab: 'records', render: renderRecords, after: afterRecords };
const REC = { q: '' };

function recRow(view, ic, title, sub, badge) {
  return '<div class="setrow" data-act="goto" data-view="' + view + '">' +
    '<span class="ic">' + ic + '</span><div class="bd"><div class="tt">' + esc(title) +
    (badge ? ' <span class="chip' + (badge.cls ? ' ' + badge.cls : '') + '">' + esc(badge.t) + '</span>' : '') +
    '</div><div class="sub">' + esc(sub) + '</div></div><span class="ar">›</span></div>';
}

function searchAllHtml(q) {
  q = (q || '').trim().toLowerCase();
  if (!q) return '';
  const hits = [];
  (S.timeline || []).forEach(x => {
    const txt = [x.title, x.type, x.hospital, x.doctor, x.content, x.ocrText].join(' ').toLowerCase();
    if (txt.includes(q)) hits.push({ ic: '🏥', tag: '诊疗', title: x.title, sub: x.date + ' ' + (x.type || ''), act: 'goto', view: 'timeline' });
  });
  (S.labs || []).forEach(x => {
    const names = Object.keys(x.items || {}).map(k => (REF[k] && REF[k].name) || k).join(' ');
    const txt = [x.type, x.date, x.note, names].join(' ').toLowerCase();
    if (txt.includes(q)) hits.push({ ic: '🩸', tag: '检查', title: x.date + ' ' + (x.type || '检查'), sub: names.slice(0, 40), act: 'goto', view: 'labs' });
  });
  (S.symptoms || []).forEach(x => {
    const pr = SYMPTOM_PRESETS.find(y => y.id === x.type) || { icon: '⚡', name: x.type };
    const txt = [pr.name, x.desc, x.action, JSON.stringify(x.data || {})].join(' ').toLowerCase();
    if (txt.includes(q)) hits.push({ ic: pr.icon, tag: '症状', title: x.date + ' ' + pr.name, sub: (x.desc || '').slice(0, 40), act: 'goto', view: 'symptoms' });
  });
  (S.meds || []).forEach(x => {
    const txt = [x.name, x.purpose, x.note, x.strength].join(' ').toLowerCase();
    if (txt.includes(q)) hits.push({ ic: '💊', tag: '药品', title: x.name, sub: x.dose + (x.purpose ? ' · ' + x.purpose : ''), act: 'goto', view: 'meds' });
  });
  (S.files || []).forEach(x => {
    if ([x.name, x.kind, x.note].join(' ').toLowerCase().includes(q)) hits.push({ ic: '📁', tag: '资料', title: x.name, sub: x.kind + ' · ' + (x.date || ''), act: 'goto', view: 'files' });
  });
  (S.memos || []).forEach(x => {
    if ([x.title, x.group, x.content].join(' ').toLowerCase().includes(q)) hits.push({ ic: '📝', tag: '备忘', title: x.title, sub: (x.content || '').slice(0, 40), act: 'goto', view: 'memos' });
  });
  (S.costs || []).forEach(x => {
    if ([x.cat, x.note].join(' ').toLowerCase().includes(q)) hits.push({ ic: '💰', tag: '花费', title: x.cat + ' ¥' + (+x.amount || 0), sub: x.date + ' ' + (x.note || ''), act: 'goto', view: 'costs' });
  });
  if (!hits.length) return card('', '<p class="small muted center" style="margin:6px 0">未在病程记录中找到「' + esc(q) + '」</p>');
  return card('🔍 站内匹配（' + hits.length + '条）', hits.slice(0, 15).map(h =>
    '<div class="item" data-act="' + h.act + '" data-view="' + h.view + '" style="padding:8px 0">' +
    '<span class="ic">' + h.ic + '</span><div class="bd"><div class="tt"><span class="chip blue">' + h.tag + '</span> ' + esc(h.title) + '</div>' +
    (h.sub ? '<div class="sub">' + esc(h.sub) + '</div>' : '') + '</div><span class="rt">›</span></div>').join(''));
}

function renderRecords() {
  const ap = activePhase();
  let html = '';

  /* 顶部全局搜索 */
  html += '<div style="margin-bottom:10px"><input type="text" class="inp" id="recSearch" placeholder="🔍 全局搜索：药品 / 化验 / 症状 / 病历 / 备忘 / 花费" value="' + esc(REC.q) + '"></div>';
  html += '<div id="recSearchOut">' + searchAllHtml(REC.q) + '</div>';

  /* 复诊一页纸快捷入口 */
  html += card('📄 门诊 / 复诊准备',
    '<div class="spread"><div><div class="small muted">自动汇总分子档案、在用药、近3次血象、近期症状与影像</div></div>' +
    '<button class="btn mini" data-act="goto" data-view="briefing">生成问诊小抄</button></div>');

  /* 当前治疗阶段骨架状态 */
  if (ap) {
    let extra = '';
    if (ap.cycleDays && ap.start) {
      const el = daysBetween(ap.start, todayStr()) + 1;
      extra = ' · 第' + Math.ceil(el / ap.cycleDays) + '周期第' + (((el - 1) % ap.cycleDays) + 1) + '天';
    } else if (ap.start) extra = ' · 第' + (daysBetween(ap.start, todayStr()) + 1) + '天';
    html += '<div style="margin:0 0 10px"><span class="chip amber" data-act="goto" data-view="phases" style="cursor:pointer">🗂 当前阶段：' + esc(ap.name) + esc(extra) + '</span></div>';
  } else {
    html += card('🗂 先建一个治疗阶段',
      '<p class="small muted" style="margin:0 0 10px">治疗阶段是病程记录的<b>归类骨架</b>：检查、症状、花费、资料都能挂在对应阶段下。</p>' +
      '<div class="rowgap"><button class="btn" data-act="phPresets">⚡ 常用阶段模板</button>' +
      '<button class="btn ghost" data-act="phNew">＋ 自定义阶段</button></div>');
  }

  const tr = S.treatments || {};
  const trSub = [
    tr.rt && tr.rt.enabled ? ('放疗' + (tr.rt.doneFractions || 0) + '/' + (tr.rt.totalFractions || 30) + '次') : '',
    tr.ttf && tr.ttf.enabled ? ('电场' + (tr.ttf.logs || []).length + '天') : '',
    tr.steroids && tr.steroids.enabled ? ('激素' + (tr.steroids.steps || []).length + '步') : ''
  ].filter(Boolean).join(' · ') || '放疗进度、肿瘤电场佩戴、激素递减计划';

  const costTotal = S.costs.reduce((s, x) => s + (+x.amount || 0), 0);
  const groups = [
    { n: '核心病程与治疗', rows: [
      ['phases', '🗂', '治疗阶段', S.phases.length ? S.phases.length + ' 个阶段 · 点进去可改日期与周期' : '未创建 · 建议先建'],
      ['timeline', '🏥', '诊疗与 MRI 时间线', S.timeline.length ? S.timeline.length + ' 条就诊 / 手术 / 放化疗 / 影像' : '记录门诊、住院、手术、放化疗、MRI'],
      ['treatments', '☢️', '专病治疗追踪（放疗/电场/激素）', trSub],
      ['labs', '🩸', '检查记录', S.labs.length ? S.labs.length + ' 次 · 趋势图、横向对比与化疗阈值' : '拍照/粘贴识别化验单，异常自动提醒'],
      ['symptoms', '⚡', '症状记录', S.symptoms.length ? S.symptoms.length + ' 条 · 20类专病处置卡与恢复追踪' : '癫痫 / 偏瘫 / 头痛 / 血栓等20类症状'],
      ['meds', '💊', '药品管理', S.meds.length ? S.meds.length + ' 种药 · 周期模式、余量、交互提醒' : '化疗药周期模式、小数剂量、余量提醒']
    ] },
    { n: '事务台账（花费 / 资料 / 备忘 / 节点）', rows: [
      ['costs', '💰', '花费台账', S.costs.length ? S.costs.length + ' 笔 · 合计 ¥' + costTotal.toLocaleString() : '按分类/阶段记账，支持子费用'],
      ['files', '📁', '资料库', S.files.length ? S.files.length + ' 份资料' : '病历、发票、检查报告集中归档'],
      ['memos', '📝', '备忘录', S.memos.length ? S.memos.length + ' 条 · 支持重复提醒' : '门诊要问的问题、报销待办'],
      ['dates', '⏰', '重要日期', S.dates.length ? S.dates.length + ' 个 · 首页倒数提醒' : '复查、抽血、手术时间窗倒数']
    ] }
  ];

  for (const g of groups) {
    html += '<div class="sec-title">' + esc(g.n) + '</div>';
    html += card('', g.rows.map(r => recRow(r[0], r[1], r[2], r[3])).join(''));
  }

  return html;
}

function afterRecords() {
  const inp = $('#recSearch');
  if (!inp || inp.dataset.bound) return;
  inp.dataset.bound = '1';
  let composing = false;
  const upd = () => {
    REC.q = inp.value;
    const out = $('#recSearchOut');
    if (out) out.innerHTML = searchAllHtml(REC.q);
  };
  inp.addEventListener('compositionstart', () => { composing = true; });
  inp.addEventListener('compositionend', () => { composing = false; upd(); });
  inp.addEventListener('input', () => { if (!composing) upd(); });
}
