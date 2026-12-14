'use strict';
/* ============ 今日（家属驾驶舱 V2.0） ============ */
Routes.today = { title: '微光同行护理台', tab: 'today', render: renderToday };
let _tipOffset = 0;
let _todaySchedOpen = false;

function renderToday() {
  const t = todayStr();
  const p = S.patient || {};
  const ap = activePhase();
  const name = p.name ? p.name : '';
  let html = '';

  /* 1) 轻量化存储与备份状态条 */
  const lastBk = (S.settings && S.settings.lastBackupAt) || 0;
  const hasRecords = (S.labs.length + S.meds.length + S.timeline.length + S.costs.length) > 0;
  const bkDays = lastBk ? Math.floor((Date.now() - lastBk) / 864e5) : null;
  const bkWarn = hasRecords && (!lastBk || bkDays >= 14);
  html += '<div class="bk-bar' + (bkWarn ? ' warn' : '') + '" data-act="goto" data-view="settings">' +
    '<span>🔒 数据仅存本机 · ' + (lastBk ? ('上次备份 ' + (bkDays === 0 ? '今天' : bkDays + '天前')) : '尚未导出备份') + '</span>' +
    '<b>' + (bkWarn ? '建议去备份 ›' : '数据管理 ›') + '</b></div>';

  if (S.settings && S.settings.isSample) {
    html += '<div class="sample-bar" data-act="clearSample"><span>🧪 当前含演示体验数据 · 可看顺手后随时重置</span><b>一键清空 ›</b></div>';
  }

  /* 2) 使用指南 & 问候 */
  html += '<div class="rowgap" style="margin:-2px 0 10px">' +
    '<span class="chip amber" data-act="showHelp" style="cursor:pointer">📖 3分钟上手</span>' +
    '<span class="chip blue" data-act="goto" data-view="briefing" style="cursor:pointer">📄 生成复诊小抄</span>' +
    '<span class="chip" data-act="pcOpen" style="cursor:pointer;background:#fef3c7;color:#92400e">💛 患者提示卡</span>' +
    '</div>';

  html += '<div class="hello"><div class="av">' + (name ? '🌟' : '👋') + '</div><div class="who">' +
    '<b>' + greeting() + (name ? '，' + esc(name) + '家属' : '') + '</b>' +
    '<div class="sub">' + fmtDate(t) + ' ' + weekday(t) + ' · 第' + Math.ceil((new Date(t) - new Date(t.slice(0, 4) + '-01-01')) / 864e5 + 1) + '天</div></div></div>';

  /* 3) 当前治疗阶段 + 路线站定位 */
  const curSt = PATHWAY_STAGES.find(s => s.id === guessCurrentStageId());
  if (ap) {
    let extra = '';
    if (ap.cycleDays && ap.start) {
      const el = daysBetween(ap.start, t) + 1;
      extra = ' · 第' + Math.ceil(el / ap.cycleDays) + '周期第' + (((el - 1) % ap.cycleDays) + 1) + '天';
    } else if (ap.start) extra = ' · 第' + (daysBetween(ap.start, t) + 1) + '天';
    html += '<div class="rowgap" style="margin:-4px 0 12px">' +
      '<span class="chip amber" data-act="goto" data-view="phases" style="cursor:pointer">🗂 ' + esc(ap.name) + esc(extra) + '</span>' +
      (curSt ? '<span class="chip green" data-act="goto" data-view="pathway" style="cursor:pointer">🧭 路线' + curSt.step + ' ' + esc(curSt.name) + ' ›</span>' : '') +
      '</div>';
  } else if (name) {
    html += '<div class="rowgap" style="margin:-4px 0 12px">' +
      '<span class="chip amber" data-act="goto" data-view="phases" style="cursor:pointer">🗂 还没建治疗阶段 · 点这里建</span>' +
      (curSt ? '<span class="chip green" data-act="goto" data-view="pathway" style="cursor:pointer">🧭 治疗路线图 ›</span>' : '') +
      '</div>';
  }

  /* 4) 急症速查入口 */
  html += '<div style="margin:-2px 0 12px"><button class="btn block" style="background:#fff;color:var(--danger);border:1.5px solid var(--danger);box-shadow:none" data-act="emgOpen">🚨 突发情况怎么办（6类急救速查）</button></div>';

  /* 5) 活跃健康预警（仅采纳未过期最新检测 + 症状联动 + 药物交互警告） */
  const ha = activeHealthAlerts();
  const medWarns = medInteractionAlerts().filter(a => a.level === 'warn');
  const mergedAlerts = ha.alerts.concat(medWarns);
  if (mergedAlerts.length) {
    const tops = mergedAlerts.slice(0, 3);
    html += card('🔔 健康预警' + (ha.refDate ? ' <span class="tiny muted">截至' + fmtDay(ha.refDate) + '</span>' : ''),
      tops.map(a => '<div class="alert ' + a.level + '"><span class="em">' + (a.level === 'danger' ? '🚨' : a.level === 'warn' ? '⚠️' : '💡') + '</span><div><b>' + esc(a.title) + '</b>' + esc(a.advice).slice(0, 96) + (a.advice.length > 96 ? '…' : '') + '</div></div>').join('') +
      '<div class="small" style="text-align:right"><span class="card-a link" data-act="goto" data-view="labs">查看检查记录 ›</span></div>');
  }

  /* 5b) V2.1 关键时间窗自动提醒（仅展示 danger/warn 急迫时间窗，直达对应工具） */
  const winAlerts = typeof computeClinicalWindows === 'function'
    ? computeClinicalWindows(S).filter(w => w.level === 'danger' || w.level === 'warn').slice(0, 2)
    : [];
  if (winAlerts.length) {
    html += card('🧭 关键时间窗自动提醒',
      winAlerts.map(w => '<div class="radar-card ' + w.level + '" data-act="pwRadarGo" data-view="' + esc(w.view || 'pathway') + '" data-stage="' + esc(w.stageId || '') + '" data-kbtab="' + esc(w.kbTab || '') + '">' +
        '<div class="spread"><b>' + esc(w.title) + '</b><span class="chip ' + (w.level === 'danger' ? 'red' : 'amber') + '">' + esc(w.badge) + '</span></div>' +
        '<div class="tiny muted" style="margin-top:3px">' + esc(w.detail) + '</div></div>').join(''),
      '<span class="card-a link" data-act="pwGenTimers">⚡ 同步日期</span>');
  }

  /* 6) 提醒中心：倒数提醒 + 周期备忘 + 药品余量 */
  const cdItems = [];
  S.dates.forEach(d => { const n = nextOccurDate(d); if (n) cdItems.push({ next: n, label: esc(d.title), view: 'dates' }); });
  S.memos.forEach(m => { const n = memoNextDate(m); if (n) cdItems.push({ next: n, label: '📝 ' + esc(m.title) + '（第' + memoRoundNo(m) + '轮）', view: 'memos' }); });
  medStockAlerts().forEach(a => cdItems.push({ stock: true, urgent: a.urgent, label: esc(a.text), view: 'meds' }));
  cdItems.sort((a, b) => (b.stock ? 1 : 0) - (a.stock ? 1 : 0) || (a.next || '').localeCompare(b.next || ''));
  const dts = cdItems.slice(0, 6);
  if (dts.length) {
    html += card('⏰ 提醒中心 <span class="tiny muted">倒数 · 药品余量</span>', chipBar(dts.map(d => {
      const left = d.next ? daysBetween(t, d.next) : 999;
      const cls = d.stock ? (d.urgent ? 'red' : 'amber') : left < 0 ? '' : left <= 3 ? 'red' : left <= 7 ? 'amber' : '';
      return '<span class="chip ' + cls + '" data-act="goto" data-view="' + d.view + '">' + d.label + (d.stock ? '' : ' · ' + (left < 0 ? '已过' + (-left) + '天' : left === 0 ? '就是今天' : left + '天后')) + '</span>';
    }).join('')));
  }

  /* 7) 首启引导 */
  if (!name) {
    html += card('👋 欢迎使用微光同行护理台',
      '<p class="small muted" style="margin:0 0 8px">专为胶质瘤病友家庭打造的全周期专病护理台，所有数据<b>仅保存在本机</b>：</p>' +
      '<div class="setrow" data-act="qaProfile"><span class="ic">1️⃣</span><div class="bd"><div class="tt">建立专病档案</div><div class="sub">分型/IDH/MGMT/手术日——自动匹配治疗路线与时间窗</div></div><span class="ar">›</span></div>' +
      '<div class="setrow" data-act="qaPhases"><span class="ic">2️⃣</span><div class="bd"><div class="tt">创建治疗阶段</div><div class="sub">手术期 / 放化疗期 / 辅助化疗周期</div></div><span class="ar">›</span></div>' +
      '<div class="setrow" data-act="qaLab"><span class="ic">3️⃣</span><div class="bd"><div class="tt">录入或拍照识别化验单</div><div class="sub">自动翻译血象与替莫唑胺参考标准</div></div><span class="ar">›</span></div>');
  }

  /* 8) 今日用药 + 专病治疗执行 */
  const plan = todayMedPlan();
  html += card('💊 今日用药 <span class="tiny muted">' + plan.filter(x => x.status === 'taken').length + '/' + plan.length + ' 已服</span>', plan.length ?
    plan.map(x => {
      const done = x.status === 'taken';
      return '<div class="item" data-act="medTakeSheet" data-id="' + x.m.id + '" data-time="' + x.time + '" style="padding:9px 0">' +
        '<span class="ic">💊</span><div class="bd"><div class="tt">' + esc(x.m.name) + ' <span class="tiny muted">' + esc(x.m.dose || '') + '</span></div>' +
        '<div class="sub">' + x.time + (x.m.purpose ? ' · ' + esc(x.m.purpose) : '') + '</div></div>' +
        '<button class="chip ' + (done ? 'green' : '') + '" data-act="medQuickTake" data-id="' + x.m.id + '" data-time="' + x.time + '">' + (done ? '✓ 已服' : '服用') + '</button></div>';
    }).join('') : emptyBox('💊', S.meds.some(m => !medPaused(m)) ? '今天没有需要服用的药物（休药期或已暂停）' : '还没有添加药品，可在「病程 → 药品管理」中添加', '<button class="btn mini ghost" data-act="goto" data-view="meds">去添加</button>'),
    '<span class="card-a link" data-act="goto" data-view="meds">全部 ›</span>');

  /* 若开启了放疗/电场/激素递减，显示紧凑今日专病执行卡 */
  const tr = S.treatments || {};
  const trRows = [];
  if (tr.rt && tr.rt.enabled && (tr.rt.doneFractions || 0) < (tr.rt.totalFractions || 30)) {
    trRows.push('<div class="spread" style="padding:5px 0"><span>☢️ 放疗进度：<b>' + (tr.rt.doneFractions || 0) + '/' + (tr.rt.totalFractions || 30) + '次</b></span>' +
      '<button class="chip green" data-act="rtTick" data-d="1">＋ 完成1次</button></div>');
  }
  if (tr.ttf && tr.ttf.enabled) {
    const todayTtf = (tr.ttf.logs || []).find(l => l.date === t);
    trRows.push('<div class="spread" style="padding:5px 0"><span>⚡ 今日电场：<b>' + (todayTtf ? todayTtf.hours + 'h' : '未打卡') + '</b></span>' +
      '<button class="chip amber" data-act="ttfLog">记佩戴时长</button></div>');
  }
  if (tr.steroids && tr.steroids.enabled && (tr.steroids.steps || []).some(s => !s.done)) {
    const curStStep = tr.steroids.steps.find(s => !s.done);
    trRows.push('<div class="spread" style="padding:5px 0"><span>💉 当前激素：<b>' + esc(curStStep.doseText) + '</b></span>' +
      '<span class="card-a link" data-act="goto" data-view="treatments">详情 ›</span></div>');
  }
  if (trRows.length) {
    html += card('🩺 专病治疗执行', trRows.join(''), '<span class="card-a link" data-act="goto" data-view="treatments">管理 ›</span>');
  }

  /* 9) 今日场景护理贴士 */
  html += todayTipCard();

  /* 10) 今日日程（默认紧凑折叠：仅展示未完成前2项 + 进度，展开可看全部） */
  const ck = S.checkins[t] || {};
  const sched = (S.schedule || []).filter(x => x.on !== false).sort((a, b) => a.time.localeCompare(b.time));
  const doneSchedCnt = sched.filter(x => !!ck[x.id]).length;
  const pctSched = sched.length ? Math.round(doneSchedCnt / sched.length * 100) : 0;
  let schedBody = '';
  if (!sched.length) {
    schedBody = emptyBox('🗓', '在"患者端→今日日程"里添加吃饭吃药睡觉提醒');
  } else {
    const canCollapse = sched.length > 3;
    const shownSched = (canCollapse && !_todaySchedOpen)
      ? sched.filter(x => !ck[x.id]).slice(0, 2)
      : sched;
    schedBody = '<div class="prog-bar" style="margin:2px 0 8px"><div class="prog-fill" style="width:' + pctSched + '%"></div></div>' +
      (shownSched.length ? shownSched.map(x => {
        const done = !!ck[x.id];
        return '<div class="item" data-act="ckSched" data-id="' + x.id + '" style="padding:8px 0">' +
          '<span class="ic">' + (x.icon || '📌') + '</span><div class="bd"><div class="tt" style="' + (done ? 'text-decoration:line-through;opacity:.55' : '') + '">' + esc(x.title) + '</div></div>' +
          '<span class="rt">' + x.time + (done ? ' · ✓' : '') + '</span></div>';
      }).join('') : '<div class="small" style="color:var(--ok);padding:4px 0">🎉 今日 ' + sched.length + ' 项日程已全部完成</div>') +
      (canCollapse ? '<div style="text-align:center;margin-top:6px"><button type="button" class="chip chip-toggle" data-act="todaySchedToggle">' +
        (_todaySchedOpen ? '收起日程 ▴' : '展开全部 ' + sched.length + ' 项 ▾') + '</button></div>' : '');
  }
  html += card('🗓 今日日程 <span class="tiny muted">' + doneSchedCnt + '/' + sched.length + ' 完成</span>',
    schedBody, '<span class="card-a link" data-act="goto" data-view="patient">编辑 ›</span>');

  /* 11) 快速记录 */
  html += '<div class="sec-title">快速记录</div><div class="qgrid">' +
    [['🩸', '化验血象', 'qaLab', 1], ['🌡️', '体温血压', 'qaVitals', 1], ['⚡', '记症状', 'qaSymptom', 1], ['💊', '药品管理', 'gotoMeds', 1],
    ['🏥', '门诊/住院', 'qaVisit', 0], ['📄', '问诊小抄', 'qaBrief', 0], ['🗺️', '治疗路线', 'qaPathway', 0], ['💰', '记花费', 'qaCost', 0]]
      .map(q => '<div class="q' + (q[3] ? ' hi' : '') + '" data-act="' + q[2] + '"><i>' + q[0] + '</i>' + q[1] + '</div>').join('') + '</div>';

  /* 12) 最新动态 */
  const labsDesc = [...S.labs].sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  const feed = [];
  S.timeline.forEach(x => feed.push({ d: x.date + (x.time || ''), ic: '🏥', txt: x.title, sub: (x.type || '') + (x.hospital ? ' · ' + x.hospital : ''), act: 'goto', view: 'timeline' }));
  S.symptoms.forEach(x => { const pr = SYMPTOM_PRESETS.find(y => y.id === x.type) || { icon: '✍️', name: x.type }; feed.push({ d: x.date + (x.time || ''), ic: pr.icon, txt: pr.name + (x.sev ? '（' + '●'.repeat(x.sev) + '）' : ''), sub: x.desc || '', act: 'goto', view: 'symptoms' }); });
  labsDesc.forEach(x => feed.push({ d: x.date + (x.time || ''), ic: '🩸', htmlTxt: esc(x.type || '检查') + '：' + labSummaryText(x), sub: '', act: 'goto', view: 'labs' }));
  S.costs.forEach(x => feed.push({ d: x.date, ic: '💰', txt: x.cat + ' ¥' + (+x.amount).toLocaleString(), sub: x.note || '', act: 'goto', view: 'costs' }));
  feed.sort((a, b) => b.d.localeCompare(a.d));
  if (feed.length) {
    html += '<div class="sec-title">最新动态</div>' + card('', '<div class="tline">' + feed.slice(0, 6).map(f =>
      '<li data-act="' + f.act + '" data-view="' + f.view + '" style="cursor:pointer"><span class="dt">' + fmtDay(f.d.slice(0, 10)) + '</span><div class="bd"><b style="font-size:.86rem">' + f.ic + ' ' + (f.htmlTxt ? f.htmlTxt : esc(f.txt)) + '</b>' + (f.sub ? '<div class="muted tiny">' + esc(f.sub) + '</div>' : '') + '</div></li>').join('') + '</div>');
  }
  return html;
}

Actions.todaySchedToggle = () => { _todaySchedOpen = !_todaySchedOpen; render({ keepScroll: true }); };
Actions.clearSample = () => {
  confirmSheet('一键清空演示体验数据，开始您自己的正式记录？（不可恢复）', () => {
    const keepNotify = !!(S && S.settings && S.settings.medNotify);
    const keepFont = !!(S && S.settings && S.settings.bigFont);
    S = defaultState();
    S.initialized = true;
    S.settings.bigFont = keepFont;
    S.settings.medNotify = keepNotify;
    S.settings.isSample = false;
    ensureDefaults(); saveNow(); render();
    toast('演示数据已清空，欢迎开始正式记录 ✓');
  }, '清空并开始');
};

Actions.goto = el => go(el.dataset.view);
Actions.gotoMeds = () => go('meds');
Actions.ckSched = el => {
  const t = todayStr();
  S.checkins[t] = S.checkins[t] || {};
  const id = el.dataset.id;
  if (S.checkins[t][id]) delete S.checkins[t][id]; else S.checkins[t][id] = true;
  save(); render({ keepScroll: true });
};
Actions.medQuickTake = (el, e) => {
  e.stopPropagation();
  const id = el.dataset.id, time = el.dataset.time, t = todayStr();
  const m = byId(S.meds, id);
  const i = S.medLogs.findIndex(l => l.medId === id && l.date === t && l.time === time);
  if (i > -1 && S.medLogs[i].status === 'taken') {
    S.medLogs.splice(i, 1);
    adjustStock(m, m && m.perDose ? m.perDose : 1);
  } else {
    if (i > -1) S.medLogs.splice(i, 1);
    S.medLogs.push({ id: uid(), medId: id, date: t, time, status: 'taken', at: Date.now() });
    adjustStock(m, m && m.perDose ? -m.perDose : -1);
    toast('已记录服药 ✓');
  }
  save(); render({ keepScroll: true });
  return false;
};
Actions.medTakeSheet = el => {
  const id = el.dataset.id, time = el.dataset.time, t = todayStr();
  const m = byId(S.meds, id);
  if (!m) return;
  const cur = S.medLogs.find(l => l.medId === id && l.date === t && l.time === time);
  openSheet('<div class="sheet-head"><b>' + esc(m.name) + ' · ' + time + '</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' +
    [['taken', '✓ 已服用', 'btn'], ['missed', '✗ 漏服了', 'btn danger'], ['skip', '⊘ 医嘱停用/跳过', 'btn plain'], ['del', '清除此条记录', 'btn plain']]
    .map(x => '<button class="' + x[2] + ' block" style="margin-bottom:9px" data-act="medSetStatus" data-id="' + id + '" data-time="' + time + '" data-st="' + x[0] + '">' + x[1] + '</button>').join('') +
    (cur ? '<p class="small muted center">当前状态：' + ({ taken: '已服用', missed: '漏服', skip: '跳过' }[cur.status] || '') + '</p>' : '') + '</div>');
};
Actions.medSetStatus = el => {
  const id = el.dataset.id, time = el.dataset.time, st = el.dataset.st, t = todayStr();
  const m = byId(S.meds, id);
  const i = S.medLogs.findIndex(l => l.medId === id && l.date === t && l.time === time);
  const wasTaken = i > -1 && S.medLogs[i].status === 'taken';
  if (st === 'del') { if (i > -1) S.medLogs.splice(i, 1); }
  else {
    if (i > -1) S.medLogs.splice(i, 1);
    S.medLogs.push({ id: uid(), medId: id, date: t, time, status: st, at: Date.now() });
  }
  if (m && wasTaken !== (st === 'taken')) adjustStock(m, st === 'taken' ? -(m.perDose || 1) : (m.perDose || 1));
  closeModal(); save(); render({ keepScroll: true });
};

/* ---------- 快速记录入口 ---------- */
Actions.qaProfile = () => { go('settings'); setTimeout(() => { Actions.profileEdit && Actions.profileEdit(); }, 60); };
Actions.qaPhases = () => go('phases');
Actions.qaLab = () => { go('labs'); setTimeout(() => Actions.labNew && Actions.labNew(), 60); };
Actions.qaVitals = () => { go('labs'); setTimeout(() => Actions.labVitals && Actions.labVitals(), 60); };
Actions.qaSymptom = () => { go('symptoms'); setTimeout(() => Actions.symNew && Actions.symNew(), 60); };
Actions.qaCost = () => { go('costs'); setTimeout(() => Actions.costNew && Actions.costNew(), 60); };
Actions.qaVisit = () => { go('timeline'); setTimeout(() => Actions.tlNew && Actions.tlNew(), 60); };
Actions.qaMemo = () => { go('memos'); setTimeout(() => Actions.memoNew && Actions.memoNew(), 60); };
Actions.qaFile = () => { go('files'); setTimeout(() => Actions.fileNew && Actions.fileNew(), 60); };
Actions.qaBrief = () => go('briefing');
Actions.qaPathway = () => go('pathway');

function labSummaryText(rec) {
  const prefer = ['WBC', 'NEUT', 'PLT', 'HGB', 'ALT', 'TEMP', 'BP_SYS'];
  const parts = [];
  const items = rec.items || {};
  const abnorm = Object.keys(items).filter(k => REF[k] && statusOf(k, items[k]) && statusOf(k, items[k]).dir !== 'ok');
  const keys = (abnorm.length ? abnorm : []).concat(prefer.filter(k => items[k] != null && !abnorm.includes(k))).slice(0, 3);
  for (const k of keys) {
    const st = statusOf(k, items[k]);
    parts.push(REF[k].name.replace('#', '').replace('%', '%') + ' ' + items[k] + (st && st.text ? '<span class="st-' + st.level + '">' + st.text + '</span>' : ''));
  }
  return parts.join(' · ') || '已录入';
}

/* ---------- 今日场景护理贴士（结合阶段/周期/放疗/激素/独立最新血常规） ---------- */
function todayTipCard() {
  const t = todayStr();
  let phase = 'always';
  const cm = S.meds.find(m => m.active !== false && m.cycle && medCycleInfo(m, t));
  if (cm) phase = medCycleInfo(cm, t).on ? 'onDose' : 'offDose';

  /* 独立按指标取近30天最新血常规，不被纯体征记录截断 */
  const cut30 = addDays(t, -30);
  const nRec = latestLabWith('NEUT', null, 30);
  const pRec = latestLabWith('PLT', null, 30);
  const wRec = latestLabWith('WBC', null, 30);
  const low = (nRec && nRec.date >= cut30 && nRec.items.NEUT < 1.5) ||
              (pRec && pRec.date >= cut30 && pRec.items.PLT < 100) ||
              (wRec && wRec.date >= cut30 && wRec.items.WBC < 3.5);
  const inRt = S.treatments && S.treatments.rt && S.treatments.rt.enabled && (S.treatments.rt.doneFractions || 0) < (S.treatments.rt.totalFractions || 30);
  const onSteroid = S.meds.some(m => m.active !== false && /地塞米松|甲泼尼龙|泼尼松/.test(m.name || ''));

  let pool = CARE_TIPS.filter(x => x.w === phase || x.w === 'always');
  if (inRt) pool = CARE_TIPS.filter(x => x.w === 'rt').concat(pool);
  if (onSteroid) pool = CARE_TIPS.filter(x => x.w === 'steroid').concat(pool);
  if (low) pool = CARE_TIPS.filter(x => x.w === 'lowBlood').concat(pool);

  const tip = pool[(Math.floor(Date.now() / 864e5) + _tipOffset) % pool.length];
  return card('💡 今日护理贴士 <span class="tiny muted">' + (phase === 'onDose' ? '服药期' : phase === 'offDose' ? '休药期' : '') + (low ? ' · 血象偏低' : '') + '</span>',
    '<div class="alert info" style="margin-bottom:0"><span class="em">' + tip.icon + '</span><div><b>' + esc(tip.t) + '</b>' + esc(tip.x) + '</div></div>',
    '<span class="card-a link" data-act="tipNext" style="margin-right:10px">↻ 换一条</span><span class="card-a link" data-act="goto" data-view="knowledge">指南 ›</span>');
}
Actions.tipNext = () => { _tipOffset++; render({ keepScroll: true }); };

Actions.emgOpen = () => {
  openSheet('<div class="sheet-head"><b>🚨 突发情况速查（6类急救红线）</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' +
    '<p class="tiny muted" style="margin:0 0 10px">保持冷静，按条目处理；红色为拨打120或急诊的红线。依据 dGRE 指南与急救常识整理，不能替代专业急救指导。</p>' +
    EMERGENCY_STEPS.map(s =>
      '<div style="background:#fff;border:1.5px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:10px">' +
      '<b style="font-size:.98rem">' + s.icon + ' ' + esc(s.t) + '</b>' +
      '<div class="small" style="margin-top:6px;line-height:1.7">' + s.dos.map(d => '<div>✅ ' + esc(d) + '</div>').join('') + '</div>' +
      '<div class="small" style="margin-top:4px;line-height:1.7;color:var(--warn)">' + s.donts.map(d => '<div>⛔ ' + esc(d) + '</div>').join('') + '</div>' +
      '<div class="alert danger" style="margin:8px 0 0"><span class="em">📞</span><div>' + esc(s.call) + '</div></div></div>').join('') + '</div>');
};
