'use strict';
/* ============ 一键生成复诊「问诊小抄」一页纸 ============ */
Routes.briefing = { title: '复诊问诊小抄', tab: 'records', back: true, render: renderBriefing };
const BR = { anon: true };

function calcAge(birth) {
  if (!birth || !/^\d{4}/.test(birth)) return '';
  const y = +birth.slice(0, 4);
  const nowY = new Date().getFullYear();
  return (nowY - y > 0 && nowY - y < 120) ? (nowY - y) + '岁' : '';
}

function buildBriefingData() {
  const p = S.patient || {};
  const pf = p.profile || {};
  const t = todayStr();
  const ap = activePhase();
  const age = calcAge(p.birth);
  const label = BR.anon
    ? [(p.gender || '患者'), age, (pf.whoGrade ? 'WHO ' + pf.whoGrade + '级' : '')].filter(Boolean).join(' / ') || '胶质瘤患者（已匿名）'
    : [(p.name || '患者'), (p.gender || ''), age].filter(Boolean).join(' / ');

  /* 分子与手术摘要 */
  const molParts = [];
  if (pf.idh === 'mutant') molParts.push('IDH突变');
  else if (pf.idh === 'wildtype') molParts.push('IDH野生');
  if (pf.mgmt === 'methylated') molParts.push('MGMT甲基化');
  else if (pf.mgmt === 'unmethylated') molParts.push('MGMT非甲基化');
  if (pf.codeletion1p19q === 'yes') molParts.push('1p/19q共缺失');
  if (pf.tert === 'mutant') molParts.push('TERT突变');
  if (pf.h3k27m === 'mutant') molParts.push('H3K27M突变');
  if (pf.otherMut) molParts.push(pf.otherMut);
  const molStr = molParts.length ? molParts.join('，') : (p.molecular || '未填');

  const sxStr = p.surgeryDate
    ? (p.surgeryDate + '（术后第' + daysBetween(p.surgeryDate, t) + '天' + (pf.resection ? '，' + pf.resection : '') + '）')
    : '未填';

  /* 在用药物 */
  const actMeds = (S.meds || []).filter(m => !medPaused(m)).map(m => {
    const ci = medCycleInfo(m, t);
    const cyc = ci ? (' [' + medCycleText(m) + ']') : '';
    return m.name + (m.dose ? ' ' + m.dose : '') + ((m.times && m.times.length) ? ' (' + m.times.join('/') + ')' : '') + cyc;
  });

  /* 近3次含核心血象/肝功化验 */
  const coreLabs = [...(S.labs || [])]
    .filter(r => r && r.items && ['WBC', 'NEUT', 'PLT', 'HGB', 'ALT', 'AST'].some(k => r.items[k] != null))
    .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')))
    .slice(0, 3)
    .map(r => {
      const it = r.items;
      const pts = [];
      for (const k of ['WBC', 'NEUT', 'PLT', 'HGB', 'ALT', 'AST']) {
        if (it[k] == null) continue;
        const st = statusOf(k, it[k]);
        pts.push(REF[k].name.replace('#', '') + ':' + it[k] + (st && st.text ? st.text : ''));
      }
      return r.date + ' → ' + pts.join(' | ');
    });

  /* 近30天症状 */
  const cut30 = addDays(t, -30);
  const syms30 = [...(S.symptoms || [])]
    .filter(x => x && x.date >= cut30)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const epCount = syms30.filter(x => x.type === 'epilepsy').length;
  const symLines = syms30.slice(0, 5).map(x => {
    const pr = SYMPTOM_PRESETS.find(y => y.id === x.type) || { name: x.type };
    return x.date + ' ' + pr.name + (x.sev ? '(' + x.sev + '/5分)' : '') + (x.desc ? '：' + x.desc.slice(0, 32) : '');
  });

  /* 最近2次影像 */
  const mris = [...(S.timeline || [])]
    .filter(x => x && (x.type === '影像(MRI/CT)' || /MRI|核磁|CT/i.test(x.title || '')))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .slice(0, 2)
    .map(x => x.date + ' ' + x.title + (x.content ? '：' + x.content.slice(0, 60) : ''));

  /* 待问问题：优先置顶医疗备忘，否则取当前路线站问题 */
  const qMemo = (S.memos || []).find(m => m && (m.pinned || /问|门诊/.test(m.title || '')));
  let questions = [];
  if (qMemo && qMemo.content) {
    questions = qMemo.content.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6);
  } else {
    const curSt = PATHWAY_STAGES.find(s => s.id === guessCurrentStageId()) || PATHWAY_STAGES[0];
    questions = curSt.questions.slice();
  }

  /* 专病治疗追踪摘要（放疗 / TTFields / 激素递减） */
  const tr = S.treatments || {};
  const trLines = [];
  if (tr.rt && (tr.rt.enabled || (tr.rt.doneFractions || 0) > 0)) {
    trLines.push('放疗（' + (tr.rt.tech || '调强放疗') + '）：已完成 ' + (tr.rt.doneFractions || 0) + '/' + (tr.rt.totalFractions || 30) + ' 次' +
      (tr.rt.totalDose ? ' · ' + tr.rt.totalDose : '') +
      (tr.rt.endDate ? ' · 结束 ' + tr.rt.endDate : tr.rt.startDate ? ' · 始于 ' + tr.rt.startDate : '') +
      (tr.rt.syncTmz ? '（同步TMZ）' : ''));
  }
  if (tr.ttf && tr.ttf.enabled) {
    const tLogs = [...(tr.ttf.logs || [])].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 7);
    const tgt = tr.ttf.targetHours || 18;
    const avg7 = tLogs.length ? (tLogs.reduce((s, x) => s + (+x.hours || 0), 0) / tLogs.length).toFixed(1) : '—';
    const pass7 = tLogs.filter(x => (+x.hours || 0) >= tgt).length;
    trLines.push('肿瘤电场（TTFields）：近7次日均 ' + avg7 + 'h，达标 ' + pass7 + '/' + tLogs.length + ' 天（目标≥' + tgt + 'h/天）');
  }
  if (tr.steroids && (tr.steroids.enabled || (tr.steroids.steps || []).length)) {
    const steps = tr.steroids.steps || [];
    const curStep = steps.find(s => !s.done);
    trLines.push('激素递减（' + (tr.steroids.drug || '地塞米松') + '）：' + (curStep ? '当前 ' + curStep.doseText : steps.length ? '已完成全部 ' + steps.length + ' 步计划' : '已开启追踪'));
  }

  return { t, label, diag: p.diagnosis || '未填', molStr, sxStr, kps: pf.kps || '未评', apName: ap ? ap.name : '未设置', allergy: p.allergy || '无', actMeds, trLines, coreLabs, epCount, symLines, mris, questions };
}

function briefingPlainText(d) {
  return [
    '# ✦ 胶友互助 · 微光同行｜复诊问诊小抄（' + d.t + '）',
    '患者标签：' + d.label + ' | KPS：' + d.kps + ' | 过敏：' + d.allergy,
    '诊断：' + d.diag,
    '分子分型：' + d.molStr,
    '手术时间：' + d.sxStr,
    '当前治疗阶段：' + d.apName,
    ...(d.trLines && d.trLines.length ? ['', '【专病治疗进展】', ...d.trLines.map((x, i) => (i + 1) + '. ' + x)] : []),
    '',
    '【当前在用药物】',
    ...(d.actMeds.length ? d.actMeds.map((x, i) => (i + 1) + '. ' + x) : ['（暂无登记）']),
    '',
    '【近3次血象/肝功】',
    ...(d.coreLabs.length ? d.coreLabs : ['（暂无登记）']),
    '',
    '【近30天症状与癫痫】' + (d.epCount ? '（癫痫发作 ' + d.epCount + ' 次）' : ''),
    ...(d.symLines.length ? d.symLines : ['（近30天无症状记录）']),
    '',
    '【近期影像(MRI)】',
    ...(d.mris.length ? d.mris : ['（暂无影像记录）']),
    '',
    '【今天最想问医生的问题】',
    ...d.questions,
    '',
    '——',
    '胶友互助 · 微光同行（病友群公益工具 · 仅作就诊沟通辅助，诊疗方案以主治医生为准）'
  ].join('\n');
}

function renderBriefing() {
  const d = buildBriefingData();
  let html = card('📄 一键复诊问诊小抄',
    '<p class="small muted" style="margin:0 0 10px">自动汇总档案、专病治疗进度、在用药、近3次化验、近30天症状与影像结论，方便在5分钟门诊高效沟通或直接复制给医生。</p>' +
    '<label class="fldswitch" style="margin:0 0 10px"><span style="font-size:.88rem;font-weight:600">🕶 匿名脱敏模式（隐藏姓名与电话）</span>' +
    '<input type="checkbox" class="sw" data-act="brToggleAnon" ' + (BR.anon ? 'checked' : '') + '></label>' +
    '<div class="rowgap"><button class="btn" data-act="brCopy">📋 复制纯文本</button><button class="btn ghost" data-act="brPrint">🖨️ 打印一页纸</button><button class="btn plain" data-act="brFull">📱 截屏全屏看</button></div>');

  html += '<div class="brief-box">' +
    '<div class="brief-brand">' +
      '<span>' + (typeof BRAND_STAR_SVG === 'function' ? BRAND_STAR_SVG(20) : '🌟') + ' <b>胶友互助 · 微光同行</b>｜复诊问诊小抄</span>' +
      '<span class="tiny">' + esc(d.t) + '</span>' +
    '</div>' +
    '<h3>一、病情一句话摘要</h3>' +
    '<div><b>标签：</b>' + esc(d.label) + ' · <b>KPS：</b>' + esc(d.kps) + ' · <b>过敏：</b>' + esc(d.allergy) + '</div>' +
    '<div><b>诊断：</b>' + esc(d.diag) + '</div>' +
    '<div><b>分子：</b>' + esc(d.molStr) + '</div>' +
    '<div><b>手术：</b>' + esc(d.sxStr) + ' · <b>当前阶段：</b>' + esc(d.apName) + '</div>' +
    (d.trLines && d.trLines.length ? '<h3>📌 专病治疗进度（放疗 / 电场 / 激素）</h3><ul style="margin:4px 0;padding-left:18px">' + d.trLines.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') +
    '<h3>二、当前在用药物（' + d.actMeds.length + '种）</h3>' +
    (d.actMeds.length ? '<ul style="margin:4px 0;padding-left:18px">' + d.actMeds.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<div class="muted">暂无在用药物记录</div>') +
    '<h3>三、近期血象 / 肝功变化</h3>' +
    (d.coreLabs.length ? d.coreLabs.map(x => '<div>• ' + esc(x) + '</div>').join('') : '<div class="muted">暂无检查记录</div>') +
    '<h3>四、近30天症状记录' + (d.epCount ? ' <span class="chip red">癫痫 ' + d.epCount + '次</span>' : '') + '</h3>' +
    (d.symLines.length ? d.symLines.map(x => '<div>• ' + esc(x) + '</div>').join('') : '<div class="muted">近30天无症状记录</div>') +
    '<h3>五、近期影像（MRI）</h3>' +
    (d.mris.length ? d.mris.map(x => '<div>• ' + esc(x) + '</div>').join('') : '<div class="muted">暂无影像记录</div>') +
    '<h3>六、本次最想问医生的问题</h3>' +
    d.questions.map(q => '<div>' + esc(q) + '</div>').join('') +
    '<div class="tiny muted" style="margin-top:10px;border-top:1px dashed var(--line);padding-top:7px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span>✦ 胶友互助 · 微光同行（病友群）免费公益工具</span><span>仅供就医沟通辅助，诊疗方案以主治医生为准</span></div>' +
    '</div>';
  return html;
}

Actions.brToggleAnon = el => { BR.anon = !!el.checked; render({ keepScroll: true }); };
Actions.brCopy = () => copyText(briefingPlainText(buildBriefingData()));
Actions.brPrint = () => {
  const d = buildBriefingData();
  const hdr = typeof brandPrintHeader === 'function' ? brandPrintHeader('复诊问诊小抄（' + d.t + '）') : ('<div class="prt-title">复诊问诊小抄（' + esc(d.t) + '）</div>');
  const html = hdr +
    '<div class="prt-row"><span>患者标签 / KPS / 过敏</span><b>' + esc(d.label + ' / KPS ' + d.kps + ' / ' + d.allergy) + '</b></div>' +
    '<div class="prt-row"><span>诊断与分子分型</span><b>' + esc(d.diag + ' · ' + d.molStr) + '</b></div>' +
    '<div class="prt-row"><span>手术与当前阶段</span><b>' + esc(d.sxStr + ' · ' + d.apName) + '</b></div>' +
    (d.trLines && d.trLines.length ? '<div class="prt-sec">专病治疗进度</div>' + d.trLines.map(x => '<div>• ' + esc(x) + '</div>').join('') : '') +
    '<div class="prt-sec">在用药物</div>' + (d.actMeds.map(x => '<div>• ' + esc(x) + '</div>').join('') || '<div>暂无</div>') +
    '<div class="prt-sec">近3次血象/肝功</div>' + (d.coreLabs.map(x => '<div>• ' + esc(x) + '</div>').join('') || '<div>暂无</div>') +
    '<div class="prt-sec">近30天症状与近期影像</div>' + (d.symLines.concat(d.mris).map(x => '<div>• ' + esc(x) + '</div>').join('') || '<div>暂无</div>') +
    '<div class="prt-sec">想问医生的问题</div>' + d.questions.map(q => '<div>' + esc(q) + '</div>').join('') +
    '<div class="prt-sec">现场医嘱速记（就诊填写）</div><div>调整方案：___________________ 复查时间：___________________</div>' +
    '<p class="prt-tip">✦ 胶友互助 · 微光同行（病友群公益工具）· 仅供就医沟通辅助，具体诊疗请遵医嘱</p>';
  doPrint(html, '微光同行-复诊问诊小抄-' + d.t);
};
Actions.brFull = () => {
  const box = $('.brief-box');
  if (!box) return;
  openSheet('<div class="sheet-head"><b>📱 问诊小抄（截屏留存）</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' + box.outerHTML + '</div>');
};
