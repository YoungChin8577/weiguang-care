'use strict';
/* ============ 诊疗时间线（含结构化MRI） + 治疗阶段 ============ */
Routes.timeline = { title: '诊疗与MRI时间线', tab: 'records', back: true, render: renderTimeline };
Routes.phases = { title: '治疗阶段', tab: 'records', back: true, render: renderPhases };
const TL = { phase: '' };
const MRI_CONC_MAP = {
  postop: '术后基线/无明显残留',
  stable: '较前稳定/未见进展',
  pseudo: '疑似假性进展（治疗反应）',
  rn: '疑似放射性坏死',
  progress: '提示进展/复发',
  other: '其他/待MDT复核'
};

function renderTimeline() {
  let list = [...S.timeline].sort((a, b) => (b.date + (b.endDate || '')).localeCompare(a.date + (a.endDate || '')));
  if (TL.phase) list = list.filter(x => x.phaseId === TL.phase);
  let html = '';
  html += chipBar('<span class="chip' + (TL.phase === '' ? ' on' : '') + '" data-act="tlFilter" data-id="">全部</span>' +
    S.phases.map(p => '<span class="chip' + (TL.phase === p.id ? ' on' : '') + '" data-act="tlFilter" data-id="' + p.id + '"><span class="dot" style="background:' + (p.color || '#0e7c6b') + '"></span>' + esc(p.name) + '</span>').join('') +
    '<span class="chip amber" data-act="goto" data-view="phases">🗂 管理阶段</span>',
    { key: 'tl.phases', collapse: true, style: 'margin-bottom:10px' });
  html += card('🏥 新增诊疗 / 影像记录',
    '<p class="small muted" style="margin:0 0 10px">按时间顺序记录门诊、住院、手术、放疗、化疗与增强MRI；影像记录支持标注术后72h基线、序列与光盘位置。</p>' +
    '<div class="rowgap"><button class="btn" data-act="tlNew">＋ 新增记录</button><button class="btn ghost" data-act="tlNewOpd">📋 记门诊</button><button class="btn ghost" data-act="tlNewAdm">🛏️ 记住院</button><button class="btn plain" data-act="tlNewMri">🩻 记MRI影像</button></div>');
  if (!list.length) html += card('', emptyBox('🏥', '暂无诊疗记录', '<button class="btn mini" data-act="tlNew">＋ 新增</button>'));
  else {
    let month = '';
    html += list.map(x => {
      const m = monthOf(x.date);
      const head = m !== month ? '<div class="sec-title" style="margin-top:14px">' + esc(m.replace('-', '年 ')) + '月</div>' : '';
      month = m;
      const range = x.endDate && x.endDate !== x.date ? ' ~ ' + fmtDay(x.endDate) : '';
      const mriTag = (x.mri && x.mri.isBaseline72h) ? '<span class="chip green">72h基线</span>' : (x.mri && x.mri.conclusion ? '<span class="chip blue">' + esc(MRI_CONC_MAP[x.mri.conclusion] || x.mri.conclusion) + '</span>' : '');
      return head + '<div class="vt"><div class="ve" style="margin-bottom:2px">' +
        '<div class="item" data-act="tlDetail" data-id="' + x.id + '" style="border:none;padding:0 0 4px">' +
        '<div class="bd"><div class="vd">' + fmtDate(x.date) + weekday(x.date) + range + '</div>' +
        '<div class="vt2"><span class="tag ' + typeTagClass(x.type) + '">' + esc(x.type || '其他') + '</span> ' + esc(x.title) + ' ' + mriTag + '</div>' +
        ((x.hospital || x.doctor) ? '<div class="vs">' + esc([x.hospital, x.dept, x.doctor].filter(Boolean).join(' · ')) + '</div>' : '') +
        ((x.images || []).length ? '<div class="vs">📎 照片' + x.images.length + '张</div>' : '') + phaseTag(x.phaseId) + '</div></div></div></div>';
    }).join('');
  }
  return html;
}
Actions.tlFilter = el => { TL.phase = el.dataset.id; render({ keepScroll: true }); };
function openTlForm(rec, presetType) {
  const isEdit = !!rec;
  rec = rec || {};
  const mri0 = rec.mri || {};
  const type0 = rec.type || presetType || '门诊';
  openForm({
    title: isEdit ? '编辑诊疗记录' : '新增诊疗记录',
    fields: [
      { key: 'type', label: '类型', type: 'select', options: TIMELINE_TYPES.map(t => t.v), value: type0 },
      { key: 'title', label: '标题', type: 'text', value: rec.title, required: true, placeholder: '如：术后72h增强MRI / 门诊随访' },
      { key: 'date', label: '日期', type: 'date', value: rec.date || todayStr(), required: true },
      { key: 'endDate', label: '结束日期（住院/疗程可选）', type: 'date', value: rec.endDate || '' },
      { key: 'hospital', label: '医院', type: 'text', value: rec.hospital || '' },
      { key: 'dept', label: '科室', type: 'text', value: rec.dept || '' },
      { key: 'doctor', label: '医生', type: 'text', value: rec.doctor || '' },
      { type: 'head', label: '影像(MRI/CT)结构化信息（仅影像类显示）' },
      { key: 'mriBase', label: '属于术后 48~72 小时基线 MRI', type: 'switch', value: !!mri0.isBaseline72h },
      { key: 'mriConc', label: '本次影像倾向结论', type: 'select', options: [{ v: '', t: '暂不选择' }].concat(Object.keys(MRI_CONC_MAP).map(k => ({ v: k, t: MRI_CONC_MAP[k] }))), value: mri0.conclusion || '' },
      { key: 'mriSeqs', label: '检查包含的序列（多选）', type: 'checks', options: ['T1增强', 'FLAIR', 'DWI/ADC', '灌注(DSC)', 'MRS', '氨基酸PET'], value: mri0.seqs || [] },
      { key: 'mriMedia', label: '光盘 / U盘 / 胶片存放位置', type: 'text', value: mri0.mediaPlace || '', placeholder: '如：客厅书柜黑色袋 + 网盘备份' },
      { key: 'content', label: '内容摘要', type: 'textarea', value: rec.content || '', rows: 4, placeholder: '医生意见、影像描述、方案调整…' },
      { key: 'phaseId', label: '所属治疗阶段', type: 'select', options: phaseOptions(), value: rec.phaseId || (activePhase() || {}).id || '' },
      { type: 'head', label: '费用（选填，分项与资料可保存后在详情里管理）' },
      { key: 'costTotal', label: '总费用（元）', type: 'number', value: rec.costTotal || '', placeholder: '如 118000' },
      { key: 'costSelf', label: '其中个人支付（元，自动同步至花费台账）', type: 'number', value: rec.costSelf || '', hint: '填写后自动在花费台账生成联动记录；⚠️ 若分项已填自费金额且与之是同一笔钱，请勿重复填写' },
      { key: 'images', label: '病历/报告照片（可拍照后OCR提取文字）', type: 'images', value: rec.images || [] }
    ],
    onOpen: form => {
      const tp = form.querySelector('[name="type"]');
      const mriKeys = ['mriBase', 'mriConc', 'mriSeqs', 'mriMedia'];
      const syncMri = () => {
        const show = tp && tp.value === '影像(MRI/CT)';
        mriKeys.forEach(k => {
          const el = form.querySelector('[name="' + k + '"]');
          if (!el) return;
          const box = el.closest('.fld') || el.closest('.fldswitch');
          if (box) box.style.display = show ? '' : 'none';
        });
        form.querySelectorAll('.fhead').forEach(h => { if (h.textContent.indexOf('影像(MRI/CT)') > -1) h.style.display = show ? '' : 'none'; });
      };
      if (tp) { tp.addEventListener('change', syncMri); syncMri(); }
    },
    onSubmit: d => {
      const mriObj = d.type === '影像(MRI/CT)' ? {
        isBaseline72h: !!d.mriBase, conclusion: d.mriConc || '', seqs: d.mriSeqs || [], mediaPlace: (d.mriMedia || '').trim()
      } : null;
      const obj = { id: isEdit ? rec.id : uid(), type: d.type, title: d.title.trim(), date: d.date, endDate: d.endDate, hospital: d.hospital.trim(), dept: d.dept.trim(), doctor: d.doctor.trim(), content: d.content, phaseId: d.phaseId, images: d.images, ocrText: rec.ocrText || '',
        mri: mriObj,
        costTotal: parseFloat(d.costTotal) || 0, costSelf: parseFloat(d.costSelf) || 0,
        costItems: rec.costItems || [], docs: rec.docs || [], costLinked: (rec && rec.costLinked) || '' };
      const prevLinked = obj.costLinked;
      if (!(obj.costSelf > 0)) {
        if (prevLinked && byId(S.costs, prevLinked)) { delById(S.costs, prevLinked); obj.costLinked = ''; setTimeout(() => toast('个人支付已清零，联动花费记录已移除'), 350); }
      } else if (prevLinked && byId(S.costs, prevLinked)) {
        const c = byId(S.costs, prevLinked);
        c.amount = obj.costSelf; c.date = obj.date; c.phaseId = obj.phaseId; c.note = obj.title + '（个人支付部分）';
      } else {
        const c = { id: uid(), date: obj.date, cat: '治疗费', amount: obj.costSelf, phaseId: obj.phaseId, note: obj.title + '（个人支付部分）', images: [], tlId: obj.id, sub: [] };
        S.costs.push(c); obj.costLinked = c.id;
        setTimeout(() => toast('个人支付 ¥' + obj.costSelf + ' 已同步至花费台账'), 350);
      }
      let itSynced = 0, itRemoved = 0;
      (obj.costItems || []).forEach(ci => {
        const amt = +ci.amount || 0;
        const prev = ci.cid ? byId(S.costs, ci.cid) : null;
        if (amt > 0) {
          const noteTxt = obj.title + ' · ' + ci.cat + (ci.name ? '（' + ci.name + '）' : '') + '（自费）';
          if (prev) { prev.amount = amt; prev.date = obj.date; prev.phaseId = obj.phaseId; prev.cat = tlCatToCostCat(ci.cat); prev.note = noteTxt; }
          else { const c = { id: uid(), date: obj.date, cat: tlCatToCostCat(ci.cat), amount: amt, phaseId: obj.phaseId, note: noteTxt, images: [], tlId: obj.id, sub: [] }; S.costs.push(c); ci.cid = c.id; }
          itSynced++;
        } else if (prev) { delById(S.costs, ci.cid); ci.cid = ''; itRemoved++; }
      });
      const keepIds = new Set([obj.costLinked, ...(obj.costItems || []).map(ci => ci.cid).filter(Boolean)]);
      S.costs.filter(c => c.tlId === obj.id && !keepIds.has(c.id) && (c.note || '').includes('（自费）')).forEach(c => { delById(S.costs, c.id); itRemoved++; });
      if (itSynced || itRemoved) setTimeout(() => toast('分项自费金额已联动花费台账（同步' + itSynced + '笔' + (itRemoved ? '，移除' + itRemoved + '笔' : '') + '）'), 480);
      if (isEdit) { const i = S.timeline.findIndex(x => x.id === rec.id); if (i > -1) S.timeline[i] = obj; }
      else S.timeline.push(obj);
    }
  });
}
Actions.tlNew = () => openTlForm(null);
Actions.tlNewOpd = () => openTlForm(null, '门诊');
Actions.tlNewAdm = () => openTlForm(null, '住院');
Actions.tlNewMri = () => openTlForm(null, '影像(MRI/CT)');
Actions.tlDetail = el => tlDetailSheet(el.dataset.id);
function tlDetailSheet(id) {
  const x = byId(S.timeline, id);
  if (!x) return;
  const range = x.endDate && x.endDate !== x.date ? ' ~ ' + fmtDate(x.endDate) : '';
  let body = '<div class="small muted" style="margin-bottom:8px">' + fmtDate(x.date) + weekday(x.date) + range + ' · <span class="tag ' + typeTagClass(x.type) + '">' + esc(x.type || '') + '</span></div>';
  body += '<table class="tb">' +
    (x.hospital ? '<tr><th style="width:30%">医院</th><td>' + esc(x.hospital) + '</td></tr>' : '') +
    (x.dept ? '<tr><th>科室</th><td>' + esc(x.dept) + '</td></tr>' : '') +
    (x.doctor ? '<tr><th>医生</th><td>' + esc(x.doctor) + '</td></tr>' : '') +
    (x.phaseId && getPhase(x.phaseId) ? '<tr><th>阶段</th><td>' + phaseTag(x.phaseId) + '</td></tr>' : '') + '</table>';
  if (x.mri) {
    body += '<div class="alert tmz" style="margin-top:8px"><span class="em">🩻</span><div>' +
      (x.mri.isBaseline72h ? '<span class="chip green">术后 72h 基线 MRI</span> ' : '') +
      (x.mri.conclusion ? '<b>' + esc(MRI_CONC_MAP[x.mri.conclusion] || x.mri.conclusion) + '</b>' : '<b>影像记录</b>') +
      ((x.mri.seqs || []).length ? '<div class="tiny" style="margin-top:3px">序列：' + x.mri.seqs.map(esc).join(' · ') + '</div>' : '') +
      (x.mri.mediaPlace ? '<div class="tiny">💿 光盘/资料位置：' + esc(x.mri.mediaPlace) + '</div>' : '') +
      '<div style="margin-top:5px"><span class="card-a link" data-act="tlJumpMriDiff">🔍 对照术后6类影像鉴别表 ›</span></div>' +
      '</div></div>';
  }
  if (x.content) body += '<p class="small" style="margin:12px 0 0;white-space:pre-wrap">' + esc(x.content) + '</p>';
  if (x.ocrText) body += '<div class="alert info" style="margin-top:10px"><span class="em">📄</span><div><b>病历OCR文字</b><span class="tiny" style="white-space:pre-wrap">' + esc(x.ocrText.slice(0, 300)) + (x.ocrText.length > 300 ? '…' : '') + '</span></div></div>';
  if ((x.images || []).length) body += '<div style="margin-top:10px">' + imgStrip(x.images) + '</div>';

  const cItems = x.costItems || [];
  const cSum = cItems.reduce((s, c) => s + (+c.amount || 0), 0);
  const linkedCosts = S.costs.filter(c => c.tlId === x.id);
  const linkedSum = linkedCosts.reduce((s, c) => s + (+c.amount || 0), 0);
  body += '<div class="fhead" style="margin-left:0">💰 费用明细</div>';
  if (!(x.costTotal > 0) && !(x.costSelf > 0) && !cItems.length && !linkedCosts.length) {
    body += '<p class="small muted">未录入费用：点"编辑"填总费用/个人支付，或点下方添加分项。</p>';
  } else {
    body += '<div class="rowgap" style="margin-bottom:8px">' +
      '<span class="chip">总费用 ¥' + (+(x.costTotal || 0) || cSum).toLocaleString() + '</span>' +
      '<span class="chip amber">个人支付 ¥' + (+(x.costSelf || 0)).toLocaleString() + '</span>' +
      (cSum ? '<span class="chip red">分项自费合计 ¥' + cSum.toLocaleString() + '</span>' : '') +
      (linkedCosts.length ? '<span class="chip green">花费台账关联 ' + linkedCosts.length + '笔 · ¥' + linkedSum.toLocaleString() + '</span>' : '') + '</div>';
    if (cItems.length) {
      body += '<table class="tb"><tr><th>分类</th><th>自费金额</th><th></th></tr>' + cItems.map(ci =>
        '<tr><td>' + esc(ci.cat) + (ci.name ? '<div class="tiny muted">' + esc(ci.name) + '</div>' : '') + '</td>' +
        '<td class="num">¥' + (+ci.amount || 0).toLocaleString() + '</td>' +
        '<td><span class="rowgap"><button class="chip" data-act="tlCostItemEdit" data-id="' + x.id + '" data-cid="' + ci.id + '">改</button><button class="chip" data-act="tlCostItemDel" data-id="' + x.id + '" data-cid="' + ci.id + '">删</button></span></td></tr>').join('') +
        (cSum ? '<tr><th>分项自费合计</th><th class="num" colspan="2">¥' + cSum.toLocaleString() + '</th></tr>' : '') + '</table>' +
        '<p class="tiny muted" style="margin-top:4px">自费金额保存后已自动逐笔同步至花费台账；若"个人支付"与分项自费是同一笔钱，请勿两边都填。</p>';
    }
    if (x.costSelf > 0 && x.costLinked && byId(S.costs, x.costLinked)) body += '<p class="tiny muted" style="margin-top:4px">✓ 个人支付已自动同步至花费台账。</p>';
  }
  body += '<div class="rowgap" style="margin:8px 0 0"><button class="btn ghost mini" data-act="tlCostItemNew" data-id="' + x.id + '">＋ 添加费用分项</button>' +
    (x.costLinked && byId(S.costs, x.costLinked) ? '<button class="btn ghost mini" data-act="tlViewCost" data-id="' + x.id + '">💰 查看联动花费</button>' : '') + '</div>';

  const docs = x.docs || [];
  body += '<div class="fhead" style="margin-left:0;margin-top:14px">🗂 关键资料存档（发票/病历/诊断证明）</div>';
  if (!docs.length) body += '<p class="small muted">暂无。建议存档：发票、病历/出院小结、诊断证明、费用清单——报销理赔都要用。</p>';
  docs.forEach(dc => {
    body += '<div class="small" style="margin:8px 0 3px"><b>' + esc(dc.kind) + '</b> <span class="tiny muted">' + (dc.images || []).length + '张</span> <button class="chip red" data-act="tlDocDel" data-id="' + x.id + '" data-did="' + dc.id + '">删除</button></div>' + imgStrip(dc.images || []);
  });
  body += '<div class="rowgap" style="margin-top:8px"><button class="btn ghost mini" data-act="tlDocNew" data-id="' + x.id + '">＋ 添加资料</button></div>';
  body += '<div class="rowgap" style="margin-top:12px">' +
    ((x.images || []).length ? '<button class="btn" data-act="tlOcr" data-id="' + x.id + '">🔍 识别病历文字</button>' : '') +
    '<button class="btn ghost" data-act="tlMemo" data-id="' + x.id + '">📝 加备忘</button>' +
    '<button class="btn ghost" data-act="tlEdit" data-id="' + x.id + '">编辑</button>' +
    '<button class="btn plain" data-act="tlDel" data-id="' + x.id + '">删除</button></div>';
  openSheet('<div class="sheet-head"><b>' + esc(x.title) + '</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' + body + '</div>');
}
Actions.tlJumpMriDiff = () => { closeModal(); go('mriDiff'); };
Actions.tlOcr = el => {
  const x = byId(S.timeline, el.dataset.id);
  if (!x) return;
  const img = (x.images || []).find(u => typeof u === 'string' && u.startsWith('data:image'));
  if (!img) { toast('没有可识别的图片', 'warn'); return; }
  openSheet('<div class="sheet-head"><b>识别病历文字</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' +
    '<div id="ocrProg" class="small muted">准备识别引擎…（首次需联网下载模型）</div>' +
    '<textarea id="tlOcrText" rows="10" class="inp" style="font-size:.84rem;margin-top:8px" placeholder="识别结果"></textarea>' +
    '<div class="rowgap" style="margin-top:10px"><button class="btn" type="button" data-act="tlOcrSave" data-id="' + x.id + '">追加到记录内容</button>' +
    '<button class="btn ghost" type="button" data-act="tlOcrCopy">复制文字</button></div></div>');
  ocrImage(img, (st, p) => { const pr = $('#ocrProg'); if (pr) pr.textContent = ocrStatusCN(st) + ' ' + Math.round((p || 0) * 100) + '%'; })
    .then(t => { const ta = $('#tlOcrText'); if (ta) ta.value = t; const pr = $('#ocrProg'); if (pr) pr.textContent = '识别完成，请校对后追加'; })
    .catch(() => { const pr = $('#ocrProg'); if (pr) pr.textContent = '识别失败（可能未联网）'; });
};
Actions.tlOcrSave = el => {
  const x = byId(S.timeline, el.dataset.id);
  const ta = $('#tlOcrText');
  if (!x || !ta || !ta.value.trim()) return;
  x.ocrText = (x.ocrText ? x.ocrText + '\n' : '') + ta.value.trim();
  save(); closeModal(); toast('已追加到记录内容');
};
Actions.tlOcrCopy = () => { const ta = $('#tlOcrText'); if (ta) copyText(ta.value); };
Actions.tlEdit = el => {
  const x = byId(S.timeline, el.dataset.id);
  if (!x) return;
  closeModal();
  setTimeout(() => openTlForm(x), 200);
};
Actions.tlDel = el => {
  closeModal();
  confirmSheet('确定删除这条诊疗记录吗？其联动到花费台账的记录（个人支付/分项自费）也会一并移除。', () => {
    const x = byId(S.timeline, el.dataset.id);
    if (x) {
      const linkedIds = [];
      if (x.costLinked) linkedIds.push(x.costLinked);
      (x.costItems || []).forEach(ci => { if (ci.cid) linkedIds.push(ci.cid); });
      linkedIds.forEach(lid => { if (byId(S.costs, lid)) delById(S.costs, lid); });
      delById(S.timeline, el.dataset.id);
    }
    save(); render({ keepScroll: true }); toast('已删除，联动花费记录同步移除');
  });
};

/* ---------- 治疗阶段管理 ---------- */
const PHASE_COLORS = ['#0e7c6b', '#2563eb', '#dc2626', '#7c3aed', '#d97706', '#0891b2', '#be185d', '#65a30d'];
function renderPhases() {
  const t = todayStr();
  const list = [...S.phases].sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999'));
  let html = card('🗂 治疗阶段',
    '<p class="small muted" style="margin:0 0 10px">自定义治疗阶段（如放疗期、化疗第N周期），所有检查、症状、花费、病历都可关联阶段，形成全周期档案。</p>' +
    '<div class="rowgap"><button class="btn" data-act="phNew">＋ 新建阶段</button><button class="btn ghost" data-act="phPresets">⚡ 常用阶段模板</button></div>');
  if (!list.length) html += card('', emptyBox('🗂', '还没有治疗阶段，试试常用模板'));
  else {
    html += list.map(p => {
      const active = p.start && p.start <= t && (!p.end || p.end >= t);
      const days = p.start && p.end ? daysBetween(p.start, p.end) + 1 : p.start ? daysBetween(p.start, t) + 1 : 0;
      const nTl = S.timeline.filter(x => x.phaseId === p.id).length;
      const nLab = S.labs.filter(x => x.phaseId === p.id).length;
      const cost = S.costs.filter(x => x.phaseId === p.id).reduce((s, x) => s + (+x.amount || 0), 0);
      return card('<span class="dot" style="background:' + (p.color || '#0e7c6b') + '"></span>' + esc(p.name) + (active ? ' <span class="chip amber">进行中</span>' : ''),
        '<div class="small muted">' + (p.start ? fmtDate(p.start) : '未开始') + ' ~ ' + (p.end ? fmtDate(p.end) : (p.start ? '至今' : '—')) + (days ? ' · ' + days + '天' : '') + (p.cycleDays ? ' · 每' + p.cycleDays + '天一周期' : '') + '</div>' +
        (p.notes ? '<div class="small" style="margin-top:4px">' + esc(p.notes) + '</div>' : '') +
        '<div class="rowgap" style="margin-top:8px"><span class="chip">🏥 ' + nTl + '条记录</span><span class="chip">🩸 ' + nLab + '次检查</span><span class="chip">💰 ¥' + cost.toLocaleString() + '</span></div>' +
        '<div class="rowgap" style="margin-top:10px"><button class="btn ghost mini" data-act="phEdit" data-id="' + p.id + '">编辑</button><button class="btn plain mini" data-act="phDel" data-id="' + p.id + '">删除</button></div>');
    }).join('');
  }
  return html;
}
Actions.phNew = () => openPhForm(null);
Actions.phPresets = () => {
  openSheet('<div class="sheet-head"><b>常用阶段模板</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' +
    '<p class="small muted" style="margin:0 0 8px">点击即创建（日期可之后再改）：</p>' +
    PHASE_PRESETS.map((p, i) => '<div class="item" data-act="phAddPreset" data-i="' + i + '"><span class="ic"><span class="dot" style="background:' + p.color + '"></span></span><div class="bd"><div class="tt">' + esc(p.name) + '</div></div><span class="rt">＋</span></div>').join('') + '</div>');
};
Actions.phAddPreset = el => {
  const p = PHASE_PRESETS[+el.dataset.i];
  S.phases.push({ id: uid(), name: p.name, start: '', end: '', color: p.color, cycleDays: '', notes: '' });
  save(); render({ keepScroll: true }); toast('已创建「' + p.name + '」');
};
function openPhForm(p) {
  const isEdit = !!p;
  p = p || { color: PHASE_COLORS[S.phases.length % PHASE_COLORS.length] };
  openForm({
    title: isEdit ? '编辑阶段' : '新建治疗阶段',
    fields: [
      { key: 'name', label: '阶段名称（可自定义，如"放疗+同步化疗期"）', type: 'text', value: p.name, required: true },
      { key: 'start', label: '开始日期', type: 'date', value: p.start || '' },
      { key: 'end', label: '结束日期（留空=进行中）', type: 'date', value: p.end || '' },
      { key: 'cycleDays', label: '周期天数（选填，如化疗28天/周期，用于自动算"第X周期第Y天"）', type: 'number', value: p.cycleDays || '' },
      { key: 'color', label: '颜色', type: 'select', options: PHASE_COLORS.map(c => ({ v: c, t: '●' })), value: p.color || PHASE_COLORS[0] },
      { key: 'notes', label: '备注', type: 'textarea', value: p.notes || '', rows: 2 }
    ],
    onOpen: form => { const sel = form.querySelector('[name=color]'); if (sel) { sel.style.color = p.color; sel.onchange = () => sel.style.color = sel.value; } },
    onSubmit: d => {
      const obj = { id: isEdit ? p.id : uid(), name: d.name.trim(), start: d.start, end: d.end, cycleDays: d.cycleDays, color: d.color, notes: d.notes };
      if (isEdit) { const i = S.phases.findIndex(x => x.id === p.id); if (i > -1) S.phases[i] = obj; }
      else S.phases.push(obj);
    }
  });
}
Actions.phEdit = el => openPhForm(byId(S.phases, el.dataset.id));
/* 修复 V1.x 崩溃 Bug：直接遍历五个记录数组（不可加多余的展开运算符 ...） */
Actions.phDel = el => {
  confirmSheet('删除该阶段？已关联的记录将保留，但不再归属任何阶段。', () => {
    const id = el.dataset.id;
    delById(S.phases, id);
    [S.timeline, S.labs, S.symptoms, S.costs, S.files].forEach(list => (list || []).forEach(x => { if (x && x.phaseId === id) x.phaseId = ''; }));
    save(); render({ keepScroll: true }); toast('已删除');
  });
};

/* ---------- 住院/门诊：费用分项 · 关键资料 ---------- */
function syncCostItemLink(x, ci) {
  const amt = +ci.amount || 0;
  const prev = ci.cid ? byId(S.costs, ci.cid) : null;
  if (amt > 0) {
    const noteTxt = x.title + ' · ' + ci.cat + (ci.name ? '（' + ci.name + '）' : '') + '（自费）';
    if (prev) { prev.amount = amt; prev.date = x.date; prev.phaseId = x.phaseId; prev.cat = tlCatToCostCat(ci.cat); prev.note = noteTxt; }
    else {
      const c = { id: uid(), date: x.date, cat: tlCatToCostCat(ci.cat), amount: amt, phaseId: x.phaseId, note: noteTxt, images: [], tlId: x.id, sub: [] };
      S.costs.push(c); ci.cid = c.id;
    }
  } else if (prev) { delById(S.costs, ci.cid); ci.cid = ''; }
}
Actions.tlCostItemNew = el => {
  const x = byId(S.timeline, el.dataset.id);
  if (!x) return;
  openForm({ title: '添加费用分项', fields: [
    { key: 'cat', label: '费用分类', type: 'select', options: TL_COST_CATS, value: '床位费' },
    { key: 'name', label: '明细名称（选填，药费可填药品名）', type: 'text', value: '' },
    { key: 'amount', label: '自费金额（元）', type: 'number', hint: '自己实际掏钱的部分，保存后自动逐笔同步至花费台账' },
    { key: 'note', label: '备注', type: 'text', value: '' }
  ], onSubmit: d => {
    x.costItems = x.costItems || [];
    const ci = { id: uid(), cat: d.cat, name: (d.name || '').trim(), amount: parseFloat(d.amount) || 0, note: (d.note || '').trim(), cid: '' };
    x.costItems.push(ci);
    syncCostItemLink(x, ci);
    setTimeout(() => { try { tlDetailSheet(x.id); } catch (_) { } }, 260);
  } });
};
Actions.tlCostItemEdit = el => {
  const x = byId(S.timeline, el.dataset.id);
  const ci = x && (x.costItems || []).find(c => c.id === el.dataset.cid);
  if (!ci) return;
  closeModal();
  setTimeout(() => openForm({ title: '编辑费用分项', fields: [
    { key: 'cat', label: '费用分类', type: 'select', options: TL_COST_CATS, value: ci.cat },
    { key: 'name', label: '明细名称（选填）', type: 'text', value: ci.name || '' },
    { key: 'amount', label: '自费金额（元）', type: 'number', value: ci.amount, hint: '保存后自动同步至花费台账' },
    { key: 'note', label: '备注', type: 'text', value: ci.note || '' }
  ], onSubmit: d => {
    ci.cat = d.cat; ci.name = (d.name || '').trim(); ci.amount = parseFloat(d.amount) || 0; ci.note = (d.note || '').trim();
    syncCostItemLink(x, ci);
    setTimeout(() => { try { tlDetailSheet(x.id); } catch (_) { } }, 260);
  } }), 220);
};
Actions.tlCostItemDel = el => {
  const x = byId(S.timeline, el.dataset.id);
  if (!x) return;
  confirmSheet('删除该费用分项？其联动到花费台账的记录也会一并移除。', () => {
    const ci = (x.costItems || []).find(c => c.id === el.dataset.cid);
    if (ci && ci.cid && byId(S.costs, ci.cid)) { delById(S.costs, ci.cid); toast('联动花费记录已同步移除'); }
    x.costItems = (x.costItems || []).filter(c => c.id !== el.dataset.cid);
    save(); tlDetailSheet(x.id);
  });
};
Actions.tlDocNew = el => {
  const x = byId(S.timeline, el.dataset.id);
  if (!x) return;
  openForm({ title: '添加关键资料', fields: [
    { key: 'kind', label: '资料类型', type: 'select', options: TL_DOC_KINDS, value: '发票' },
    { key: 'images', label: '拍照/上传（发票、病历、诊断证明、费用清单…）', type: 'images', value: [] }
  ], onSubmit: d => {
    if (!d.images.length) { toast('请拍照或上传资料照片', 'warn'); return false; }
    x.docs = x.docs || [];
    x.docs.push({ id: uid(), kind: d.kind, images: d.images });
    toast('已存档 ✓');
    setTimeout(() => { try { tlDetailSheet(x.id); } catch (_) { } }, 260);
  } });
};
Actions.tlDocDel = el => {
  const x = byId(S.timeline, el.dataset.id);
  if (!x) return;
  confirmSheet('删除该份资料？', () => {
    x.docs = (x.docs || []).filter(d => d.id !== el.dataset.did);
    save(); tlDetailSheet(x.id); toast('已删除');
  });
};
Actions.tlViewCost = el => {
  const x = byId(S.timeline, el.dataset.id);
  if (!x || !x.costLinked) return;
  const c = byId(S.costs, x.costLinked);
  if (!c) { toast('联动花费记录不存在（可能已被删除）', 'warn'); return; }
  closeModal();
  setTimeout(() => costDetailSheet(c.id), 220);
};
