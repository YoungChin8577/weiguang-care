'use strict';
/* ============ 规范化治疗路线图 / 关键时间窗雷达 / 术后假性进展鉴别向导 ============ */
Routes.pathway = { title: '规范化治疗路线', tab: 'knowledge', back: true, render: () => renderPathwaySection(false) };
Routes.mriDiff = { title: '假性进展与影像鉴别', tab: 'knowledge', back: true, render: () => renderMriDiffSection(false) };

const PW = { subtype: '', openStage: '', mriQ: '', wizWin: '', wizFlags: null };

function _ageYears(birth) {
  if (!birth || !/^\d{4}/.test(birth)) return null;
  const age = new Date().getFullYear() - (+birth.slice(0, 4));
  return (age > 0 && age < 120) ? age : null;
}

function inferUserSubtype() {
  const pf = (S.patient && S.patient.profile) || {};
  if (pf.subtype && PATHWAY_SUBTYPES.some(x => x.id === pf.subtype)) return pf.subtype;
  if (pf.h3k27m === 'mutant') return 'dmg_other';
  if (pf.codeletion1p19q === 'yes') return 'oligo_1p19q';
  if (pf.idh === 'mutant') return 'astro_idh';
  if (pf.idh === 'wildtype' || pf.whoGrade === '4') return 'gbm';
  return 'gbm';
}

function guessCurrentStageId() {
  const ap = activePhase();
  const nm = ap ? (ap.name || '') : '';
  if (/术前/.test(nm)) return 'dx';
  if (/手术|住院/.test(nm)) return 'sx';
  if (/准备/.test(nm)) return 'rt_prep';
  if (/同步/.test(nm)) return 'ccrt';
  if (/辅助|周期|靶向|电场/.test(nm)) return 'adj';
  if (/随访/.test(nm)) return 'followup';
  if (/复发|进展/.test(nm)) return 'recur';
  if (/安宁|舒缓/.test(nm)) return 'palliative';
  if (S.treatments && S.treatments.rt && S.treatments.rt.enabled && (S.treatments.rt.doneFractions || 0) < (S.treatments.rt.totalFractions || 30)) return 'ccrt';
  if (S.patient && S.patient.surgeryDate && /^\d{4}-\d{2}-\d{2}$/.test(S.patient.surgeryDate)) {
    const post = daysBetween(S.patient.surgeryDate, todayStr());
    if (post <= 14) return 'sx';
    if (post <= 42) return 'rt_prep';
    return 'adj';
  }
  return 'dx';
}

function renderPathwaySection(embedded) {
  const activeSub = PW.subtype || inferUserSubtype();
  const subObj = PATHWAY_SUBTYPES.find(x => x.id === activeSub) || PATHWAY_SUBTYPES[0];
  const curStage = guessCurrentStageId();
  const curIdx = PATHWAY_STAGES.findIndex(s => s.id === curStage);
  const pf = (S.patient && S.patient.profile) || {};
  const hasProfile = !!(pf.subtype || pf.whoGrade || pf.idh || pf.mgmt || pf.codeletion1p19q);
  const age = _ageYears(S.patient && S.patient.birth);
  const wins = typeof computeClinicalWindows === 'function' ? computeClinicalWindows(S) : [];
  const pChecks = S.pathwayChecks || {};

  let html = '';

  /* 1) 关键时间窗自动雷达 */
  html += card('⏱ 关键时间窗自动雷达',
    (wins.length
      ? wins.map(w => '<div class="radar-card ' + w.level + '" data-act="pwRadarGo" data-view="' + esc(w.view || 'pathway') + '" data-stage="' + esc(w.stageId || '') + '" data-kbtab="' + esc(w.kbTab || '') + '">' +
        '<div class="spread"><b>' + esc(w.title) + '</b><span class="chip ' + (w.level === 'danger' ? 'red' : w.level === 'warn' ? 'amber' : 'blue') + '">' + esc(w.badge) + '</span></div>' +
        '<div class="tiny muted" style="margin-top:3px;line-height:1.55">' + esc(w.detail) + '</div></div>').join('')
      : '<p class="small muted" style="margin:0 0 8px">在「我的 → 患者专病档案」填好手术日期或放疗结束日后，系统会自动计算术后 72h 基线片、放疗窗口、6~12 周假性进展高发期与化疗血象谷底窗。</p>') +
    '<div class="rowgap" style="margin-top:6px"><button class="btn mini" data-act="pwGenTimers">⚡ 同步关键时间窗到重要日期</button>' +
    (!embedded ? '<button class="btn ghost mini" data-act="goto" data-view="mriDiff">🩻 假性进展鉴别向导</button>' : '') + '</div>');

  /* 2) 分子分型选择器与专属决策分支 */
  const branchNotes = (typeof PATHWAY_BRANCH_NOTES !== 'undefined' ? PATHWAY_BRANCH_NOTES : [])
    .filter(n => n.sub.includes(activeSub) && n.when(pf, age));
  html += card('🗺️ 胶质瘤规范化治疗路线图',
    (hasProfile
      ? '<div class="small" style="margin-bottom:8px">已按患者分子档案自动匹配：<b>' + esc(subObj.name) + '</b> <span class="card-a link" data-act="profileEdit">修改档案 ›</span></div>'
      : '<div class="alert info" style="margin-bottom:8px"><span class="em">🧬</span><div>尚未设置分子分型档案（当前展示通用 GBM 路径）。<span class="card-a link" data-act="profileEdit">点此录入 IDH/MGMT/1p19q ›</span></div></div>') +
    chipBar(PATHWAY_SUBTYPES.map(s => '<span class="chip' + (s.id === activeSub ? ' on' : '') + '" data-act="pwSubtype" data-id="' + s.id + '">' + esc(s.short) + '</span>').join(''),
      { key: 'pw.subtypes', collapse: false, style: 'margin-bottom:8px' }) +
    '<p class="small muted" style="margin:0 0 8px">' + esc(subObj.desc) + '</p>' +
    branchNotes.map(b => '<div class="branch-box"><b>🧬 ' + esc(b.title) + '</b><div class="tiny muted" style="margin-top:3px">' + esc(b.body) + '</div></div>').join(''));

  /* 3) 8 站全病程交互路线（含过往/当前/待进入标记 + 可勾选资料清单） */
  html += '<div class="pw-list">' + PATHWAY_STAGES.map((st, idx) => {
    const isCur = st.id === curStage;
    const isPast = curIdx > -1 && idx < curIdx;
    const isOpen = PW.openStage ? (PW.openStage === st.id) : isCur;
    const subNote = (st.bySubtype && st.bySubtype[activeSub]) || '';
    const doneDocs = st.docs.filter((_, di) => !!pChecks[st.id + ':' + di]).length;
    const statusChip = isCur
      ? '<span class="chip amber">📍 当前参考站</span>'
      : isPast
        ? '<span class="chip green">✓ 过往阶段</span>'
        : '<span class="chip">待进入</span>';

    return '<div class="pw-step' + (isCur ? ' cur' : '') + '" data-act="pwStage" data-id="' + st.id + '">' +
      '<div class="spread"><b>' + st.step + ' ' + esc(st.name) + '</b><span>' + statusChip + ' <span class="tiny muted">' + (isOpen ? '▴' : '▾') + '</span></span></div>' +
      '<div class="tiny muted" style="margin-top:3px">⏱ ' + esc(st.window) + ' · 📁 资料 ' + doneDocs + '/' + st.docs.length + '</div>' +
      (isOpen ? '<div class="pw-detail" style="margin-top:8px;border-top:1px dashed var(--line);padding-top:8px">' +
        '<div class="rowgap" style="margin-bottom:6px"><span class="badge-std">✓ ' + esc(st.stdTag) + '</span></div>' +
        '<div class="rowgap" style="margin-bottom:6px"><span class="badge-exp">🔬 ' + esc(st.expTag) + '</span></div>' +
        (subNote ? '<div class="alert tmz" style="margin:6px 0"><span class="em">🧬</span><div><b>本分型重点：</b>' + esc(subNote) + '</div></div>' : '') +
        '<div class="small" style="margin-top:6px"><b>📁 必带资料打包清单（点击勾选已备齐）：</b>' +
        st.docs.map((dc, di) => {
          const ckKey = st.id + ':' + di;
          const ok = !!pChecks[ckKey];
          return '<div class="doc-chk' + (ok ? ' done' : '') + '" data-act="pwToggleDoc" data-ck="' + esc(ckKey) + '">' +
            '<span class="box">' + (ok ? '✓' : '') + '</span><span>' + esc(dc) + '</span></div>';
        }).join('') + '</div>' +
        '<div class="small" style="margin-top:8px"><b>💬 复诊要问医生的问题：</b><ul style="margin:4px 0 6px;padding-left:18px">' +
        st.questions.map(q => '<li>' + esc(q) + '</li>').join('') + '</ul>' +
        '<div class="rowgap">' +
        '<button class="btn ghost mini" data-act="pwAddQ" data-id="' + st.id + '">📝 把本站问题加入门诊备忘</button>' +
        (st.id === 'followup' ? '<button class="btn mini" data-act="goto" data-view="mriDiff">🩻 打开假性进展/坏死鉴别向导</button>' : '') +
        '</div></div></div>' : '') +
      '</div>';
  }).join('') + '</div>';

  html += '<p class="tiny muted" style="margin-top:6px">' + esc(DISCLAIMER) + '</p>';
  return html;
}

Actions.pwSubtype = el => { PW.subtype = el.dataset.id; render({ keepScroll: true }); };
Actions.pwStage = (el, e) => {
  if (e && e.target && e.target.closest('.pw-detail')) return;
  const wasOpen = PW.openStage ? (PW.openStage === el.dataset.id) : (el.dataset.id === guessCurrentStageId());
  PW.openStage = wasOpen ? '__none__' : el.dataset.id;
  render({ keepScroll: true });
};
Actions.pwToggleDoc = (el, e) => {
  if (e) e.stopPropagation();
  const ck = el.dataset.ck;
  if (!ck) return;
  S.pathwayChecks = S.pathwayChecks || {};
  if (S.pathwayChecks[ck]) delete S.pathwayChecks[ck];
  else S.pathwayChecks[ck] = true;
  save(); render({ keepScroll: true });
};
Actions.pwRadarGo = el => {
  const v = el.dataset.view || 'pathway';
  if (el.dataset.stage) PW.openStage = el.dataset.stage;
  if (el.dataset.kbtab && typeof KBQ !== 'undefined') KBQ.tab = el.dataset.kbtab;
  if (v === 'pathway' && (current.view === 'pathway' || (current.view === 'knowledge' && typeof KBQ !== 'undefined' && KBQ.tab === 'pathway'))) {
    render({ keepScroll: true });
    return;
  }
  if (v === 'knowledge' && current.view === 'knowledge') {
    render({ keepScroll: false });
    return;
  }
  go(v);
};
Actions.pwAddQ = (el, e) => {
  if (e) e.stopPropagation();
  const st = PATHWAY_STAGES.find(x => x.id === el.dataset.id);
  if (!st) return;
  openMemoForm({
    title: '门诊问题：' + st.name,
    content: st.questions.map((q, i) => (i + 1) + '. ' + q).join('\n') + '\n\n必带资料：' + st.docs.join('、'),
    date: todayStr(), pinned: true, group: '医疗'
  });
};

Actions.pwGenTimers = () => {
  const sx = (S.patient && S.patient.surgeryDate) || '';
  let rtEnd = (S.treatments && S.treatments.rt && S.treatments.rt.endDate) || '';
  if (!rtEnd) {
    const rtTl = [...(S.timeline || [])].filter(x => x && x.type === '放疗' && (x.endDate || x.date))
      .sort((a, b) => (b.endDate || b.date || '').localeCompare(a.endDate || a.date || ''))[0];
    if (rtTl) rtEnd = rtTl.endDate || rtTl.date;
  }
  const cyc523 = (S.meds || []).find(m => m && m.active !== false && m.cycle && (m.cycle.mode === '5-23' || (+m.cycle.on === 5 && +m.cycle.off === 23)) && m.cycle.start);
  const pf = (S.patient && S.patient.profile) || {};
  if (!sx && !rtEnd && !cyc523) {
    toast('请先在患者档案填「手术日期」或填写放疗/化疗周期起始日', 'warn');
    setTimeout(() => { Actions.profileEdit && Actions.profileEdit(); }, 350);
    return;
  }
  let added = 0;
  const pushOnce = (title, date, note, repeat, cycleDays) => {
    if (!date) return;
    if (S.dates.some(d => d.title === title)) return;
    S.dates.push({ id: uid(), title, date, repeat: repeat || 'none', cycleDays: cycleDays || '', note });
    added++;
  };
  if (sx) {
    pushOnce('术后48-72h基线增强MRI（如未做请核对）', addDays(sx, 2), '术后基线片决定后续真假进展对比基准');
    pushOnce('办理门诊慢特病（门特）与医保核对', addDays(sx, 14), '取到病理报告后尽早去医院医保办办理');
    pushOnce('术后4周放疗评估窗口（GBM推荐4周内）', addDays(sx, 28), '带齐手术记录、病理/分子报告与72h基线片');
    pushOnce('术后6个月神经康复黄金期盘点', addDays(sx, 180), '评估肢体、语言、认知功能康复进展');
  }
  if (rtEnd) {
    pushOnce('放疗后1个月系统复查增强MRI', addDays(rtEnd, 30), '对照术后72h基线片，放化疗后6-12周注意区分假性进展');
    pushOnce('放疗后6-12周假性进展重点鉴别窗', addDays(rtEnd, 60), '若强化灶增大，优先核查灌注/MRS/氨基酸PET，勿单独惊慌定性');
  }
  if (cyc523) {
    const t = todayStr();
    const el = daysBetween(cyc523.cycle.start, t);
    const cycIdx = el >= 0 ? Math.floor(el / 28) : 0;
    const midDate = addDays(cyc523.cycle.start, cycIdx * 28 + 14);
    pushOnce('化疗周期中期血常规（第14-21天谷底）', midDate, '5+23 周期给药后第 14~21 天最易骨髓抑制，查中性粒与血小板', 'cycle', '28');
  }
  const latestMri = [...(S.timeline || [])]
    .filter(x => x && (x.type === '影像(MRI/CT)' || /MRI|核磁/i.test(x.title || '')) && x.date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (latestMri) {
    const months = (pf.whoGrade === '1' || pf.whoGrade === '2' || pf.subtype === 'oligo_1p19q') ? 6 : 3;
    const nextMriDate = addMonthsClamped(latestMri.date, months);
    pushOnce('定期头颅增强MRI复查（每' + months + '个月）', nextMriDate, '对比术后72h基线与上次片，提前生成问诊小抄', 'cycle', String(months * 30));
  }
  save(); render({ keepScroll: true });
  toast(added ? '已自动补充 ' + added + ' 个关键时间窗提醒到「重要日期」' : '关键时间窗已全部存在，无需重复添加');
};

/* ---------- 交互式假性进展 / 放射性坏死 / 真复发鉴别向导 + 6 类 MRI 对比表 ---------- */
const MRI_WIZ_WINDOWS = [
  { id: 'postop_early', t: '术后 <4 周' },
  { id: 'rt_6_12w', t: '放化疗后 6~12 周' },
  { id: 'rt_3_6m', t: '放疗后 3~6 个月' },
  { id: 'rt_6_24m', t: '放疗后 6~24 个月' },
  { id: 'rt_gt_2y', t: '放疗 >2 年' }
];
const MRI_WIZ_FLAGS = [
  { id: 'enhance_up', t: 'T1 增强灶扩大/新强化' },
  { id: 'mgmt_pos', t: 'MGMT 甲基化阳性' },
  { id: 'rcbv_low', t: '灌注 rCBV 降低/未升高' },
  { id: 'rcbv_high', t: '灌注 rCBV 明显升高' },
  { id: 'adc_high', t: 'ADC 升高（弥散自由）' },
  { id: 'adc_low', t: 'DWI 高 / ADC 降低（受限）' },
  { id: 'cheese_bubble', t: '奶酪样 / 皂泡样强化' },
  { id: 'corpus_callosum', t: '累及胼胝体 / 白质蔓延' },
  { id: 'new_symptom', t: '伴加重的新神经症状' }
];

function effectiveWizWin() {
  if (PW.wizWin) return PW.wizWin;
  const rtEnd = (S.treatments && S.treatments.rt && S.treatments.rt.endDate) || '';
  const t = todayStr();
  if (rtEnd && /^\d{4}-\d{2}-\d{2}$/.test(rtEnd)) {
    const d = daysBetween(rtEnd, t);
    if (d <= 95) return 'rt_6_12w';
    if (d <= 180) return 'rt_3_6m';
    if (d <= 730) return 'rt_6_24m';
    return 'rt_gt_2y';
  }
  const sx = (S.patient && S.patient.surgeryDate) || '';
  if (sx && /^\d{4}-\d{2}-\d{2}$/.test(sx) && daysBetween(sx, t) <= 28) return 'postop_early';
  return 'rt_6_12w';
}
function effectiveWizFlags() {
  if (Array.isArray(PW.wizFlags)) return PW.wizFlags;
  const pf = (S.patient && S.patient.profile) || {};
  PW.wizFlags = pf.mgmt === 'methylated' ? ['enhance_up', 'mgmt_pos'] : ['enhance_up'];
  return PW.wizFlags;
}

function renderMriWizOut() {
  const win = effectiveWizWin();
  const flags = effectiveWizFlags();
  const res = scoreMriDiff(win, flags);
  return res.candidates.map((c, idx) =>
    '<div class="diff-res' + (idx === 0 && c.score >= 3 ? ' top' : '') + '">' +
    '<div class="spread"><b>' + esc(c.name) + '</b><span class="chip ' + c.badge + '">' + esc(c.tier) + '</span></div>' +
    (c.clues.length ? '<div class="tiny" style="margin-top:4px;line-height:1.55">• ' + c.clues.map(esc).join('<br>• ') + '</div>' : '<div class="tiny muted" style="margin-top:3px">尚未勾选支持此方向的明确描述特征</div>') +
    '<div class="tiny muted" style="margin-top:4px">💬 <b>与医生讨论重点：</b>' + esc(c.advice) + '</div>' +
    '</div>'
  ).join('') +
    '<div class="alert info" style="margin:8px 0 6px"><span class="em">🔬</span><div><b>建议复诊携片与加查询问：</b>' + res.nextChecks.map(esc).join('；') + '</div></div>' +
    '<div class="rowgap" style="justify-content:space-between;align-items:center">' +
    '<button class="btn ghost mini" data-act="mriSaveMemo">📝 将鉴别线索加入门诊备忘</button>' +
    '<span class="tiny muted">' + esc(res.disclaimer) + '</span></div>';
}

function renderMriDiffSection() {
  const win = effectiveWizWin();
  const flags = effectiveWizFlags();
  const q = (PW.mriQ || '').trim().toLowerCase();
  const rows = MRI_DIFF_TABLE.filter(r => !q || (r.type + r.t1 + r.t2 + r.t1c + r.flair + r.dwi + r.adc + r.dsc + r.rule).toLowerCase().includes(q));
  let html = '';

  /* 交互式假性进展/坏死鉴别向导 */
  html += card('🩻 强化灶变大？假性进展 / 坏死 / 复发交互鉴别向导',
    '<div class="diff-wiz">' +
    '<div class="tiny muted" style="margin-bottom:4px">1️⃣ 选择目前处于术后/放疗后的哪个时间窗（已按档案预选）：</div>' +
    '<div class="chips-wrap" style="margin-bottom:10px">' +
    MRI_WIZ_WINDOWS.map(w => '<span class="chip' + (w.id === win ? ' on' : '') + '" data-act="mriWizWin" data-id="' + w.id + '">' + esc(w.t) + '</span>').join('') +
    '</div>' +
    '<div class="tiny muted" style="margin-bottom:4px">2️⃣ 勾选报告或病情中出现的描述特征（可多选，实时更新核对线索）：</div>' +
    '<div class="chips-wrap" style="margin-bottom:10px">' +
    MRI_WIZ_FLAGS.map(f => '<span class="chip' + (flags.includes(f.id) ? ' on' : '') + '" data-act="mriWizFlag" data-id="' + f.id + '">' + (flags.includes(f.id) ? '✓ ' : '') + esc(f.t) + '</span>').join('') +
    '</div>' +
    '<div id="mriWizOut">' + renderMriWizOut() + '</div>' +
    '</div>');

  /* 6 类术后病变横向对照表 */
  html += card('📊 术后 6 类病变 MRI 影像特征对照表',
    '<p class="small muted" style="margin:0 0 8px">直接输入报告关键词（如“强化增大”“rCBV升高”“奶酪/皂泡样”“ADC降低”），快速定位对应影像规律。</p>' +
    '<input type="text" class="inp" id="mriSearch" placeholder="🔍 输入报告关键词过滤：如 假性进展 / 奶酪 / rCBV / 胼胝体" value="' + esc(PW.mriQ) + '">' +
    '<div class="mri-wrap" style="margin-top:10px">' +
    (rows.length ? '<table class="tb"><tr><th>病变类型</th><th>T1WI增强</th><th>T2-FLAIR</th><th>DWI / ADC</th><th>灌注 (DSC)</th><th>时间规律与核心鉴别</th></tr>' +
      rows.map(r => '<tr><td><span class="chip ' + r.tag + '" style="white-space:normal">' + esc(r.type) + '</span></td>' +
        '<td>' + esc(r.t1c) + '</td><td>' + esc(r.flair) + '</td>' +
        '<td><b>DWI:</b>' + esc(r.dwi) + '<br><b>ADC:</b>' + esc(r.adc) + '</td>' +
        '<td>' + esc(r.dsc) + '</td><td>' + esc(r.rule) + '</td></tr>').join('') +
      '</table>' : emptyBox('🩻', '没有匹配的影像特征条目')) +
    '</div>');

  html += card('🧠 核磁序列 8 句速记口诀',
    '<ul class="small" style="margin:0;padding-left:18px;line-height:1.85">' +
    MRI_SEQ_CHEATSHEET.map(s => '<li>' + esc(s) + '</li>').join('') + '</ul>' +
    '<p class="tiny muted" style="margin:8px 0 0">' + esc(DISCLAIMER) + '</p>');
  return html;
}

Actions.mriWizWin = el => {
  PW.wizWin = el.dataset.id;
  effectiveWizFlags();
  render({ keepScroll: true });
};
Actions.mriWizFlag = el => {
  const id = el.dataset.id;
  const list = effectiveWizFlags().slice();
  const i = list.indexOf(id);
  if (i > -1) list.splice(i, 1); else list.push(id);
  PW.wizFlags = list;
  render({ keepScroll: true });
};
Actions.mriSaveMemo = () => {
  const winObj = MRI_WIZ_WINDOWS.find(w => w.id === effectiveWizWin());
  const flags = effectiveWizFlags();
  const fLabels = MRI_WIZ_FLAGS.filter(f => flags.includes(f.id)).map(f => f.t);
  const res = scoreMriDiff(effectiveWizWin(), flags);
  const top = res.candidates[0];
  const content = [
    '【影像复查核对时间窗】' + (winObj ? winObj.t : ''),
    '【勾选报告线索】' + (fLabels.length ? fLabels.join('、') : '未勾具体特征'),
    '【重点核对方向】' + (top ? top.name + '（' + top.tier + '）' : ''),
    ...(top && top.clues.length ? ['依据：' + top.clues.join('；')] : []),
    '',
    '【复诊要问主治医生的问题】',
    '1. 对比术后 48-72h 基线片和上次片，这个变化更符合' + (top ? top.name.split('（')[0] : '治疗后反应') + '还是其他情况？',
    '2. 是否需要加做脑灌注（DSC rCBV）、MRS 波谱或氨基酸 PET 进一步鉴别？',
    '3. 目前是否继续维持原有放化疗/随访计划，下一次 MRI 定在什么时候？'
  ].join('\n');
  openMemoForm({ title: 'MRI影像鉴别与复诊提问', content, date: todayStr(), pinned: true, group: '医疗' });
};

function bindMriSearch() {
  const inp = $('#mriSearch');
  if (!inp || inp.dataset.bound) return;
  inp.dataset.bound = '1';
  let composing = false;
  inp.addEventListener('compositionstart', () => { composing = true; });
  inp.addEventListener('compositionend', () => { composing = false; PW.mriQ = inp.value; updateMriTableOnly(); });
  inp.addEventListener('input', () => { if (!composing) { PW.mriQ = inp.value; updateMriTableOnly(); } });
}
function updateMriTableOnly() {
  const wrap = $('.mri-wrap');
  if (!wrap) return;
  const q = (PW.mriQ || '').trim().toLowerCase();
  const rows = MRI_DIFF_TABLE.filter(r => !q || (r.type + r.t1 + r.t2 + r.t1c + r.flair + r.dwi + r.adc + r.dsc + r.rule).toLowerCase().includes(q));
  wrap.innerHTML = rows.length ? '<table class="tb"><tr><th>病变类型</th><th>T1WI增强</th><th>T2-FLAIR</th><th>DWI / ADC</th><th>灌注 (DSC)</th><th>时间规律与核心鉴别</th></tr>' +
    rows.map(r => '<tr><td><span class="chip ' + r.tag + '" style="white-space:normal">' + esc(r.type) + '</span></td>' +
      '<td>' + esc(r.t1c) + '</td><td>' + esc(r.flair) + '</td>' +
      '<td><b>DWI:</b>' + esc(r.dwi) + '<br><b>ADC:</b>' + esc(r.adc) + '</td>' +
      '<td>' + esc(r.dsc) + '</td><td>' + esc(r.rule) + '</td></tr>').join('') + '</table>'
    : emptyBox('🩻', '没有匹配的影像特征条目');
}
Routes.mriDiff.after = bindMriSearch;
Routes.pathway.after = bindMriSearch;
