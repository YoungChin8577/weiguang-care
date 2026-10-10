'use strict';
/* ============ 记录（归口页）：所有录入类功能的集中入口 ============
   背景：底部「记录」tab 长期是死链（Routes.records 从未实现），导致 12 个模块
   没有归口页、用户只能靠今日页九宫格零散进入，「治疗阶段」更是首页完全够不到。
   本页把各模块按语义分组集中，「治疗阶段」置于首位——它是其余记录的归类骨架。 */
Routes.records = { title: '记录', tab: 'records', render: renderRecords };

function recRow(view, ic, title, sub, badge) {
  return '<div class="setrow" data-act="goto" data-view="' + view + '">' +
    '<span class="ic">' + ic + '</span><div class="bd"><div class="tt">' + esc(title) +
    (badge ? ' <span class="chip' + (badge.cls ? ' ' + badge.cls : '') + '">' + esc(badge.t) + '</span>' : '') +
    '</div><div class="sub">' + esc(sub) + '</div></div><span class="ar">›</span></div>';
}

function renderRecords() {
  const ap = activePhase();
  let html = '';

  /* 阶段状态：已建则显示当前阶段；未建则给出直达建立入口（首页原来没有这条路） */
  if (ap) {
    let extra = '';
    if (ap.cycleDays && ap.start) {
      const el = daysBetween(ap.start, todayStr()) + 1;
      extra = ' · 第' + Math.ceil(el / ap.cycleDays) + '周期第' + (((el - 1) % ap.cycleDays) + 1) + '天';
    } else if (ap.start) extra = ' · 第' + (daysBetween(ap.start, todayStr()) + 1) + '天';
    html += '<div style="margin:0 0 12px"><span class="chip amber">🗂 当前阶段：' + esc(ap.name) + esc(extra) + '</span></div>';
  } else {
    html += card('🗂 先建一个治疗阶段',
      '<p class="small muted" style="margin:0 0 10px">治疗阶段是其它记录的<b>归类骨架</b>：检查、症状、花费、资料都能挂在某个阶段下，复诊时按阶段调取最清楚。</p>' +
      '<div class="rowgap"><button class="btn" data-act="phPresets">⚡ 常用阶段模板</button>' +
      '<button class="btn ghost" data-act="phNew">＋ 自定义阶段</button></div>');
  }

  const costTotal = S.costs.reduce((s, x) => s + (+x.amount || 0), 0);
  const groups = [
    { n: '治疗框架', rows: [
      ['phases', '🗂', '治疗阶段', S.phases.length ? S.phases.length + ' 个阶段 · 点进去可改日期与周期' : '未创建 · 建议先建'],
      ['timeline', '🏥', '诊疗时间线', S.timeline.length ? S.timeline.length + ' 条就诊 / 手术 / 放化疗记录' : '记录门诊、住院、手术、放化疗']
    ] },
    { n: '检查与症状', rows: [
      ['labs', '🩸', '检查记录', S.labs.length ? S.labs.length + ' 次 · 趋势图与横向对比' : '拍照识别化验单，异常自动提醒'],
      ['symptoms', '⚡', '症状记录', S.symptoms.length ? S.symptoms.length + ' 条 · 含处理与恢复追踪' : '癫痫 / 偏瘫 / 头痛等 14 类症状']
    ] },
    { n: '用药', rows: [
      ['meds', '💊', '药品管理', S.meds.length ? S.meds.length + ' 种药 · 周期模式、余量与预警' : '化疗药周期模式、吃法、余量提醒']
    ] },
    { n: '花费与资料', rows: [
      ['costs', '💰', '花费台账', S.costs.length ? S.costs.length + ' 笔 · 合计 ¥' + costTotal.toLocaleString() : '按分类记账，可按阶段汇总'],
      ['files', '📁', '资料库', S.files.length ? S.files.length + ' 份资料' : '病历、发票、检查报告集中归档']
    ] },
    { n: '备忘与提醒', rows: [
      ['memos', '📝', '备忘录', S.memos.length ? S.memos.length + ' 条 · 支持重复提醒' : '门诊要问的问题、待办事项'],
      ['dates', '⏰', '重要日期', S.dates.length ? S.dates.length + ' 个 · 首页倒数提醒' : '复查、输液、抽血等倒数日']
    ] }
  ];

  for (const g of groups) {
    html += '<div class="sec-title">' + esc(g.n) + '</div>';
    html += card('', g.rows.map(r => recRow(r[0], r[1], r[2], r[3])).join(''));
  }

  return html;
}
