'use strict';
/* ============ 专病治疗追踪：放疗进度 / 肿瘤电场 (TTFields) / 激素递减 ============ */
Routes.treatments = { title: '专病治疗追踪', tab: 'records', back: true, render: renderTreatments };

function renderTreatments() {
  const tr = S.treatments || emptyTreatments();
  const rt = tr.rt || {};
  const ttf = tr.ttf || {};
  const st = tr.steroids || {};
  const t = todayStr();
  let html = '';

  /* 1) 放疗进度追踪 */
  const pct = rt.totalFractions > 0 ? Math.min(100, Math.round((rt.doneFractions || 0) / rt.totalFractions * 100)) : 0;
  html += card('☢️ 放射治疗进度',
    rt.enabled ?
      '<div class="spread" style="margin-bottom:6px"><div><b>' + esc(rt.tech || '调强放疗') + '</b>' +
      (rt.totalDose ? ' · <span class="tiny muted">' + esc(rt.totalDose) + '</span>' : '') +
      (rt.syncTmz ? ' <span class="chip blue">同步替莫唑胺</span>' : '') + '</div>' +
      '<b>' + (rt.doneFractions || 0) + ' / ' + (rt.totalFractions || 30) + ' 次（' + pct + '%）</b></div>' +
      '<div style="height:10px;background:#eef2f1;border-radius:99px;overflow:hidden;margin-bottom:8px"><div style="height:100%;width:' + pct + '%;background:linear-gradient(90deg,#7c3aed,#0e7c6b);border-radius:99px"></div></div>' +
      '<div class="small muted">' + (rt.startDate ? '开始：' + fmtDate(rt.startDate) : '') + (rt.endDate ? ' · 结束：' + fmtDate(rt.endDate) : '') + (rt.hospital ? ' · ' + esc(rt.hospital) : '') + '</div>' +
      (rt.note ? '<div class="small" style="margin-top:4px">' + esc(rt.note) + '</div>' : '') +
      '<div class="rowgap" style="margin-top:10px">' +
      ((rt.doneFractions || 0) < (rt.totalFractions || 30) ? '<button class="btn mini" data-act="rtTick" data-d="1">＋ 完成1次</button>' : '<span class="chip green">✓ 本程放疗已完成</span>') +
      ((rt.doneFractions || 0) > 0 ? '<button class="btn plain mini" data-act="rtTick" data-d="-1">-1</button>' : '') +
      '<button class="btn ghost mini" data-act="rtEdit">设置 / 编辑</button></div>'
      : '<p class="small muted" style="margin:0 0 8px">记录放疗技术（VMAT/TOMO/质子/大分割）、总次数与已完成次数，结束日自动衔接6-12周假性进展提示。</p>' +
        '<button class="btn mini" data-act="rtEdit">＋ 启用放疗追踪</button>');

  /* 2) 肿瘤电场治疗 TTFields */
  const tLogs = [...(ttf.logs || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const t7 = tLogs.slice(0, 7);
  const pass7 = t7.filter(x => (+x.hours || 0) >= (ttf.targetHours || 18)).length;
  const avg7 = t7.length ? (t7.reduce((s, x) => s + (+x.hours || 0), 0) / t7.length).toFixed(1) : '—';
  html += card('⚡ 肿瘤电场治疗（TTFields）',
    ttf.enabled ?
      '<div class="stat3" style="margin-bottom:8px">' +
      '<div class="s"><div class="n">' + avg7 + 'h</div><div class="l">近7次均值</div></div>' +
      '<div class="s"><div class="n">' + pass7 + '/' + t7.length + '</div><div class="l">达标(≥' + (ttf.targetHours || 18) + 'h)</div></div>' +
      '<div class="s"><div class="n">' + tLogs.length + '</div><div class="l">累计打卡</div></div></div>' +
      '<div class="rowgap" style="margin-bottom:8px"><button class="btn mini" data-act="ttfLog">＋ 记录今日佩戴时长</button><button class="btn ghost mini" data-act="ttfEdit">参数设置</button></div>' +
      (tLogs.slice(0, 5).map(l => '<div class="item" style="padding:7px 0"><span class="ic">⚡</span><div class="bd"><div class="tt">' + fmtDay(l.date) + ' · <b>' + l.hours + '小时</b> ' +
        ((+l.hours || 0) >= (ttf.targetHours || 18) ? '<span class="chip green">达标</span>' : '<span class="chip amber">不足' + (ttf.targetHours || 18) + 'h</span>') +
        (l.padChanged ? '<span class="chip blue">换贴片</span>' : '') + '</div>' +
        (l.scalpNote ? '<div class="sub">' + esc(l.scalpNote) + '</div>' : '') + '</div>' +
        '<span class="rt"><button class="chip red" data-act="ttfDelLog" data-id="' + l.id + '">删</button></span></div>').join('') || '<p class="small muted">暂无佩戴打卡，点上方开始记录。</p>')
      : '<p class="small muted" style="margin:0 0 8px">如在使用肿瘤电场治疗，可追踪每日佩戴小时数（指南目标≥18h/天）、7天依从率与换贴片/头皮状态。</p>' +
        '<button class="btn mini" data-act="ttfEdit">＋ 启用电场追踪</button>');

  /* 3) 激素（地塞米松）递减计划 */
  const steps = st.steps || [];
  html += card('💉 激素（地塞米松）递减计划',
    '<div class="alert warn" style="margin-bottom:8px"><span class="em">⚠️</span><div>激素用于控制脑水肿，<b>切勿自行突然停药或大幅减量</b>，所有减量阶梯须由主治医生制定，注意护胃与血糖血压。</div></div>' +
    (steps.length ? steps.map(s => '<div class="item" style="padding:8px 0">' +
      '<span class="ic" data-act="stToggleStep" data-id="' + s.id + '">' + (s.done ? '✅' : '⬜') + '</span>' +
      '<div class="bd" data-act="stToggleStep" data-id="' + s.id + '"><div class="tt" style="' + (s.done ? 'text-decoration:line-through;opacity:.6' : '') + '">' + esc(s.doseText) + '</div>' +
      '<div class="sub">' + (s.startDate ? fmtDate(s.startDate) : '') + (s.endDate ? ' ~ ' + fmtDate(s.endDate) : '') + '</div></div>' +
      '<span class="rt"><button class="chip red" data-act="stDelStep" data-id="' + s.id + '">删</button></span></div>').join('') : '<p class="small muted" style="margin:0 0 8px">按医嘱分段记下减量步骤（如“第1-7天 每日1次×0.5片”），完成后打勾。</p>') +
    '<div class="rowgap" style="margin-top:8px"><button class="btn mini" data-act="stAddStep">＋ 添加减量阶段</button></div>');

  return html;
}

Actions.rtEdit = () => {
  const rt = (S.treatments && S.treatments.rt) || {};
  openForm({
    title: '放疗进度设置',
    fields: [
      { key: 'enabled', label: '启用放疗进度追踪', type: 'switch', value: true },
      { key: 'tech', label: '放疗技术', type: 'select', options: ['VMAT 旋转调强', 'IMRT 调强放疗', 'TOMO 螺旋断层', '大分割短程放疗', '质子放疗', '射波刀 / 伽马刀', '其他'], value: rt.tech || 'VMAT 旋转调强' },
      { key: 'totalDose', label: '总剂量（选填）', type: 'text', value: rt.totalDose || '', placeholder: '如 60 Gy / 40 Gy' },
      { key: 'totalFractions', label: '计划总次数', type: 'number', value: rt.totalFractions || 30, required: true },
      { key: 'doneFractions', label: '已完成次数', type: 'number', value: rt.doneFractions || 0 },
      { key: 'startDate', label: '开始日期', type: 'date', value: rt.startDate || todayStr() },
      { key: 'endDate', label: '结束日期（完成后填，用于假性进展窗口提醒）', type: 'date', value: rt.endDate || '' },
      { key: 'syncTmz', label: '是否同步替莫唑胺化疗', type: 'switch', value: !!rt.syncTmz },
      { key: 'hospital', label: '放疗医院', type: 'text', value: rt.hospital || '' },
      { key: 'note', label: '备注', type: 'textarea', rows: 2, value: rt.note || '' }
    ],
    onSubmit: d => {
      const totalF = Math.max(1, +d.totalFractions || 30);
      const doneF = Math.min(totalF, Math.max(0, +d.doneFractions || 0));
      S.treatments.rt = {
        enabled: !!d.enabled, tech: d.tech, totalDose: d.totalDose.trim(),
        totalFractions: totalF,
        doneFractions: doneF,
        startDate: d.startDate, endDate: d.endDate, syncTmz: !!d.syncTmz,
        hospital: d.hospital.trim(), note: d.note.trim()
      };
      toast('放疗设置已保存');
    }
  });
};
Actions.rtTick = el => {
  const rt = S.treatments.rt;
  if (!rt) return;
  rt.doneFractions = Math.max(0, Math.min(rt.totalFractions || 99, (rt.doneFractions || 0) + (+el.dataset.d || 1)));
  if (rt.doneFractions >= rt.totalFractions && !rt.endDate) rt.endDate = todayStr();
  save(); render({ keepScroll: true });
};

Actions.ttfEdit = () => {
  const ttf = (S.treatments && S.treatments.ttf) || {};
  openForm({
    title: '电场治疗设置',
    fields: [
      { key: 'enabled', label: '启用电场追踪', type: 'switch', value: true },
      { key: 'vendor', label: '设备/品牌（选填）', type: 'text', value: ttf.vendor || '', placeholder: '如：爱普盾 / 国产电场' },
      { key: 'startDate', label: '开始佩戴日期', type: 'date', value: ttf.startDate || todayStr() },
      { key: 'targetHours', label: '每日目标小时数（指南推荐≥18h）', type: 'number', value: ttf.targetHours || 18 }
    ],
    onSubmit: d => {
      S.treatments.ttf.enabled = !!d.enabled;
      S.treatments.ttf.vendor = d.vendor.trim();
      S.treatments.ttf.startDate = d.startDate;
      S.treatments.ttf.targetHours = Math.max(1, Math.min(24, +d.targetHours || 18));
      toast('电场设置已保存');
    }
  });
};
Actions.ttfLog = () => {
  openForm({
    title: '记录今日电场佩戴时长',
    fields: [
      { key: 'date', label: '日期', type: 'date', value: todayStr(), required: true },
      { key: 'hours', label: '当日佩戴时长（小时）', type: 'number', step: '0.5', min: 0, max: 24, value: '19', required: true },
      { key: 'padChanged', label: '今日是否更换贴片', type: 'switch', value: false },
      { key: 'scalpNote', label: '头皮状态备注', type: 'text', placeholder: '如：无红痒 / 额部微红已错位贴' }
    ],
    onSubmit: d => {
      S.treatments.ttf.enabled = true;
      const logs = S.treatments.ttf.logs;
      const idx = logs.findIndex(x => x.date === d.date);
      const obj = { id: idx > -1 ? logs[idx].id : uid(), date: d.date, hours: parseFloat(d.hours) || 0, padChanged: !!d.padChanged, scalpNote: d.scalpNote.trim() };
      if (idx > -1) logs[idx] = obj; else logs.push(obj);
      toast('已记录佩戴 ' + obj.hours + ' 小时');
    }
  });
};
Actions.ttfDelLog = el => {
  confirmSheet('确定删除这条电场佩戴记录吗？', () => {
    delById(S.treatments.ttf.logs, el.dataset.id);
    save(); render({ keepScroll: true }); toast('已删除');
  });
};

Actions.stAddStep = () => {
  openForm({
    title: '添加激素递减阶段（按医嘱）',
    fields: [
      { key: 'doseText', label: '医嘱剂量与频次', type: 'text', required: true, placeholder: '如：每日1次×0.5片（0.375mg）晨服' },
      { key: 'startDate', label: '开始日期', type: 'date', value: todayStr() },
      { key: 'endDate', label: '结束日期', type: 'date', value: addDays(todayStr(), 6) }
    ],
    onSubmit: d => {
      S.treatments.steroids.enabled = true;
      S.treatments.steroids.steps.push({ id: uid(), doseText: d.doseText.trim(), startDate: d.startDate, endDate: d.endDate, done: false });
      toast('已添加减量阶段');
    }
  });
};
Actions.stToggleStep = el => {
  const s = byId(S.treatments.steroids.steps, el.dataset.id);
  if (!s) return;
  s.done = !s.done;
  save(); render({ keepScroll: true });
};
Actions.stDelStep = el => {
  confirmSheet('确定删除该激素递减阶段吗？', () => {
    delById(S.treatments.steroids.steps, el.dataset.id);
    save(); render({ keepScroll: true }); toast('已删除');
  });
};
