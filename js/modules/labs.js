'use strict';
/* ============ 检查记录：OCR录入 / 趋势 / 对比 / 智能提示 ============ */
Routes.labs = { title: '检查记录', tab: 'records', back: true, render: renderLabs };
const LM = { cmp: false, sel: [], trendKey: null };
const LAB_GROUPS = [
  { name: '血常规', keys: ['WBC', 'NEUT', 'NEUT_PCT', 'LYM', 'RBC', 'HGB', 'HCT', 'PLT'] },
  { name: '肝功能', keys: ['ALT', 'AST', 'TBIL', 'ALB'] },
  { name: '肾功能 · 电解质 · 血糖', keys: ['CREA', 'BUN', 'GLU', 'K', 'NA', 'CA'] },
  { name: '炎症', keys: ['CRP'] },
  { name: '体征', keys: ['TEMP', 'BP_SYS', 'BP_DIA', 'HR', 'SPO2', 'WT'] }
];
function guessLabType(items) {
  const k = Object.keys(items || {});
  if (k.some(x => ['TEMP', 'BP_SYS', 'HR', 'SPO2', 'WT'].includes(x)) && !k.some(x => ['WBC', 'NEUT', 'PLT', 'ALT'].includes(x))) return '体征';
  if (k.some(x => ['ALT', 'AST', 'CREA', 'BUN', 'GLU', 'K', 'NA'].includes(x))) return '肝肾功能';
  if (k.some(x => ['WBC', 'NEUT', 'PLT', 'HGB', 'RBC'].includes(x))) return '血常规';
  return '其他';
}

function renderLabs() {
  const asc = [...S.labs].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const desc = asc.slice().reverse();
  let html = '';

  html += card('📸 拍照 / 粘贴识别录入',
    '<p class="small muted" style="margin:0 0 10px">支持拍摄化验单或直接粘贴微信/手机相册识别文字，自动核对参考范围与替莫唑胺血象标准。</p>' +
    '<div class="rowgap"><button class="btn" data-act="labOcr">📷 拍照/粘贴识别</button><button class="btn ghost" data-act="labNew">✍️ 手动录入</button>' +
    '<button class="btn plain" data-act="labVitals">🌡️ 快速记体征</button><button class="btn plain" data-act="labCsv">⬇️ CSV</button></div>');

  /* 趋势图 */
  const counts = {};
  asc.forEach(r => Object.keys(r.items || {}).forEach(k => { if (REF[k]) counts[k] = (counts[k] || 0) + 1; }));
  const topKeys = Object.keys(counts).filter(k => counts[k] >= 2).sort((a, b) => counts[b] - counts[a]).slice(0, 8);
  if (topKeys.length) {
    if (!LM.trendKey || !topKeys.includes(LM.trendKey)) LM.trendKey = topKeys[0];
    const pts = asc.filter(r => r.items[LM.trendKey] != null).map(r => {
      const st = statusOf(LM.trendKey, r.items[LM.trendKey]);
      return { x: fmtDay(r.date), y: r.items[LM.trendKey], level: st ? st.level : 'ok' };
    });
    const rf = REF[LM.trendKey];
    const refObj = rf.noRefBand ? null : { lo: rf.lo, hi: rf.hi };
    html += card('📈 趋势追踪 · ' + esc(rf.name) + '（' + esc(rf.unit) + '）',
      chipBar(topKeys.map(k => '<span class="chip' + (k === LM.trendKey ? ' on' : '') + '" data-act="labTrend" data-k="' + k + '">' + esc(REF[k].name) + '</span>').join(''),
        { key: 'labs.trend', collapse: true, style: 'margin-bottom:8px' }) +
      svgLineChart(pts, refObj, rf.unit) +
      '<p class="tiny muted" style="margin:6px 0 0">' + (refObj ? '绿色带为参考区间 ' + rf.lo + ' ~ ' + rf.hi + '；红点=危急，橙点=异常。' : '按实际测量值自适应刻度展示。') + '</p>');
  }

  /* 记录列表 */
  html += '<div class="sec-title">检查记录 <span class="more"><span class="card-a link" data-act="labCmpMode">' + (LM.cmp ? '取消对比' : '选择对比') + '</span>' +
    (LM.cmp && LM.sel.length >= 2 ? ' · <span class="card-a link" data-act="labCmpRun">开始对比(' + LM.sel.length + ')</span>' : '') + '</span></div>';
  if (LM.cmp) html += '<p class="tiny muted" style="margin:0 0 8px">已选 ' + LM.sel.length + '/4 条，点记录行勾选（最早的一条为对比基准）</p>';
  if (!desc.length) {
    html += card('', emptyBox('🩸', '还没有检查记录，拍一张化验单或粘贴文字开始吧', '<button class="btn mini" data-act="labOcr">📷 拍照/粘贴识别</button>'));
  } else {
    html += card('', desc.map(r => {
      const an = analyzeLab(r);
      const worst = an.alerts.reduce((m, a) => ({ danger: 3, warn: 2, info: 1 }[a.level] || 0) > m ? ({ danger: 3, warn: 2, info: 1 }[a.level] || 0) : m, 0);
      const checked = LM.sel.includes(r.id);
      const warnChip = worst >= 3 ? '<span class="chip red">🚨 有急症提醒</span>' : worst === 2 ? '<span class="chip amber">⚠️ ' + an.alerts.filter(a => a.level === 'warn' || a.level === 'danger').length + '项异常</span>' : '';
      return '<div class="item" data-act="labDetail" data-id="' + r.id + '">' +
        '<span class="ic">🩸</span><div class="bd"><div class="tt"><span class="tag ' + typeTagClass(r.type === '体征' ? '其他' : '门诊') + '">' + esc(r.type || '检查') + '</span> ' + fmtDay(r.date) + ' ' + (r.time || '') + ' ' + warnChip + (r.source === 'ocr' ? '<span class="tiny muted">OCR</span>' : '') + '</div>' +
        '<div class="sub">' + labSummaryText(r) + '</div>' + phaseTag(r.phaseId) + '</div>' +
        (LM.cmp ? '<span class="rt"><span class="chip' + (checked ? ' on' : '') + '">' + (checked ? '✓ 已选' : '选择') + '</span></span>' : '<span class="rt">›</span>') + '</div>';
    }).join(''));
  }
  return html;
}

/* ---------- 详情 ---------- */
Actions.labDetail = el => labDetailSheet(el.dataset.id);
function labDetailSheet(id) {
  const rec = byId(S.labs, id);
  if (!rec) return;
  if (LM.cmp) {
    const i = LM.sel.indexOf(rec.id);
    if (i > -1) LM.sel.splice(i, 1); else if (LM.sel.length < 4) LM.sel.push(rec.id); else toast('最多选4条', 'warn');
    render({ keepScroll: true }); return;
  }
  const an = analyzeLab(rec);
  let body = '<div class="small muted" style="margin-bottom:8px">' + esc(rec.date) + ' ' + (rec.time || '') + ' · ' + esc(rec.type || '') + (rec.source === 'ocr' ? ' · OCR录入' : '') + '</div>';
  const items = rec.items || {};
  const custom = Object.keys(items).filter(k => k.startsWith('custom:'));
  const refKeys = Object.keys(items).filter(k => !k.startsWith('custom:'));
  if (refKeys.length) {
    body += '<div class="tb-wrap"><table class="tb"><tr><th>项目</th><th>数值</th><th>参考</th><th>状态</th></tr>' +
      refKeys.map(k => {
        const st = statusOf(k, items[k]);
        return '<tr><td>' + esc(REF[k] ? REF[k].name : k) + '</td><td class="num">' + items[k] + (REF[k] ? ' <span class="tiny muted">' + REF[k].unit + '</span>' : '') + '</td>' +
          '<td class="tiny muted">' + ((st && st.ref) ? st.ref : '-') + '</td><td class="st-' + (st ? st.level : 'ok') + '">' + (st && st.text ? st.text : '正常') + '</td></tr>';
      }).join('') + '</table></div>';
  }
  if (custom.length) body += '<div class="tb-wrap" style="margin-top:6px"><table class="tb">' + custom.map(k => '<tr><td>' + esc(k.slice(7)) + '</td><td class="num">' + items[k] + '</td><td colspan="2" class="tiny muted">自定义</td></tr>').join('') + '</table></div>';
  if (an.tmz) {
    const tmzCls = an.tmz.level === 'danger' ? 'danger' : an.tmz.level === 'warn' ? 'warn' : 'tmz';
    body += '<div class="alert ' + tmzCls + '" style="margin-top:10px"><span class="em">💊</span><div><b>替莫唑胺血象参考：' + esc(an.tmz.cond) + '</b>' + esc(an.tmz.dose) + '<br><span class="tiny">' + esc(an.tmz.note) + '</span></div></div>';
  }
  an.alerts.forEach(a => { body += '<div class="alert ' + a.level + '"><span class="em">' + (a.level === 'danger' ? '🚨' : a.level === 'warn' ? '⚠️' : '💡') + '</span><div><b>' + esc(a.title) + '</b>' + esc(a.advice) + '</div></div>'; });
  body += chmoResponseHtml(rec.items || {});
  if (an.alerts.length || an.tmz) body += '<p class="tiny muted">' + esc(DISCLAIMER) + '</p>';
  if (rec.note) body += '<p class="small" style="margin-top:8px">📝 ' + esc(rec.note) + '</p>';
  if ((rec.images || []).length) body += '<div style="margin-top:8px">' + imgStrip(rec.images) + '</div>';
  body += '<div class="rowgap" style="margin-top:12px"><button class="btn ghost" data-act="labEdit" data-id="' + rec.id + '">编辑</button><button class="btn plain" data-act="labDel" data-id="' + rec.id + '">删除</button></div>';
  openSheet('<div class="sheet-head"><b>检查详情</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' + body + '</div>');
}
Actions.labEdit = el => {
  const rec = byId(S.labs, el.dataset.id);
  if (!rec) return;
  closeModal();
  openLabForm(rec.items, rec.bp, rec.images, rec.source, rec.id, rec);
};
Actions.labDel = el => {
  closeModal();
  confirmSheet('确定删除这条检查记录吗？', () => { delById(S.labs, el.dataset.id); save(); render({ keepScroll: true }); toast('已删除'); });
};
Actions.labTrend = el => { LM.trendKey = el.dataset.k; render({ keepScroll: true }); };
Actions.labCmpMode = () => { LM.cmp = !LM.cmp; LM.sel = []; render({ keepScroll: true }); };
Actions.labCmpRun = () => {
  const recs = LM.sel.map(id => byId(S.labs, id)).filter(Boolean)
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  if (recs.length < 2) { toast('请至少选2条', 'warn'); return; }
  const keys = [];
  for (const g of LAB_GROUPS) for (const k of g.keys) if (recs.some(r => r.items[k] != null)) keys.push(k);
  recs.forEach(r => Object.keys(r.items).forEach(k => { if (!keys.includes(k)) keys.push(k); }));
  let tb = '<div style="overflow-x:auto"><table class="tb"><tr><th>项目（参考范围）</th>' + recs.map(r => '<th>' + fmtDay(r.date) + '</th>').join('') + '</tr>';
  for (const k of keys) {
    const nm = k.startsWith('custom:') ? esc(k.slice(7)) : REF[k] ? esc(REF[k].name) + '<br><span class="tiny muted">' + REF[k].unit + ' ' + REF[k].lo + '~' + REF[k].hi + '</span>' : esc(k);
    tb += '<tr><td>' + nm + '</td>' + recs.map(r => {
      const v = r.items[k];
      if (v == null) return '<td class="muted">—</td>';
      const st = statusOf(k, v);
      return '<td class="num' + (st && st.level !== 'ok' ? ' st-' + st.level : '') + '">' + v + (st && st.text ? ' ' + st.text : '') + '</td>';
    }).join('') + '</tr>';
  }
  tb += '</table></div><p class="tiny muted" style="margin-top:8px">' + esc(DISCLAIMER) + '</p>';
  openSheet('<div class="sheet-head"><b>横向对比</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' + tb + '</div>');
};

/* ---------- 录入表单（支持 openGroupIdx 指定默认展开分组 + 完整保留已有 custom:* 自定义项） ---------- */
function labItemField(k, val) {
  const r = REF[k];
  return { key: 'i_' + k, label: r.name + '（' + r.unit + '）', type: 'number', value: val != null ? val : '', hint: r.noRefBand ? '' : ('参考 ' + r.lo + ' ~ ' + r.hi) };
}

function openLabForm(items, bp, images, source, editId, rec, openGroupIdx) {
  items = items || {};
  if (bp) { items.BP_SYS = items.BP_SYS || bp.sys; items.BP_DIA = items.BP_DIA || bp.dia; }
  const groupHasValue = g => g.keys.some(k => items[k] != null && items[k] !== '');
  const anyGroupHasVal = LAB_GROUPS.some(groupHasValue);
  const targetIdx = (openGroupIdx !== undefined && openGroupIdx !== null) ? openGroupIdx : (anyGroupHasVal ? -1 : 0);
  const existingCustoms = Object.keys(items).filter(k => k.startsWith('custom:'));

  const fields = [];
  if (source === 'ocr') fields.push({ type: 'hint', label: '以下数值按OCR/粘贴结果预填，<b>请逐项核对</b>后再保存（已识别到的分组会自动展开）。' });
  fields.push({ type: 'collapse', label: '基本信息', open: true });
  fields.push({ key: 'date', label: '日期', type: 'date', value: rec ? rec.date : todayStr(), required: true });
  fields.push({ key: 'time', label: '时间', type: 'time', value: rec ? rec.time : nowTime() });
  fields.push({ key: 'type', label: '记录类型', type: 'select', options: tagOptions('labTypes', rec && rec.type), value: rec ? rec.type : (openGroupIdx === 4 ? '体征' : guessLabType(items)), hint: '类型可自定义：「我的 → 标签管理 → 检查记录类型」' });
  fields.push({ key: 'phaseId', label: '所属治疗阶段', type: 'select', options: phaseOptions(), value: rec ? rec.phaseId : (activePhase() || {}).id || '' });

  LAB_GROUPS.forEach((g, gi) => {
    const cnt = g.keys.filter(k => items[k] != null && items[k] !== '').length;
    const isOpen = (gi === targetIdx) || groupHasValue(g);
    fields.push({ type: 'collapse', label: g.name + (cnt ? '（已填 ' + cnt + ' 项）' : ''), open: isOpen });
    for (const k of g.keys) fields.push(labItemField(k, items[k]));
  });

  fields.push({ type: 'collapse', label: '自定义项目 · 备注 · 照片', open: !!((images || []).length || (rec && rec.note) || existingCustoms.length) });
  existingCustoms.forEach((ck, idx) => {
    fields.push({ key: 'ec_' + idx, label: '已有自定义项：' + ck.slice(7), type: 'number', value: items[ck], hint: '清空数值可移除此自定义项' });
  });
  fields.push({ key: 'cname', label: '新增自定义项目名称', type: 'text', placeholder: '如：铁蛋白 / D-二聚体' });
  fields.push({ key: 'cval', label: '新增自定义项目数值', type: 'number' });
  fields.push({ key: 'note', label: '备注', type: 'textarea', value: rec ? rec.note : '', placeholder: '如：空腹/感冒中/输血后' });
  fields.push({ key: 'images', label: '化验单/报告照片', type: 'images', value: images || [] });

  openForm({
    title: editId ? '编辑检查记录' : (openGroupIdx === 4 ? '快速记体征' : '录入检查记录'),
    fields,
    onOpen: form => {
      form.oninput = e => {
        const n = e.target.name;
        if (n && n.startsWith('i_')) {
          const st = statusOf(n.slice(2), e.target.value);
          e.target.style.borderColor = st && st.level === 'danger' ? 'var(--danger)' : st && st.level === 'warn' ? 'var(--warn)' : '';
        }
      };
    },
    onSubmit: data => {
      const newItems = {};
      for (const g of LAB_GROUPS) for (const k of g.keys) {
        const v = parseFloat(data['i_' + k]);
        if (isFinite(v)) newItems[k] = v;
      }
      existingCustoms.forEach((ck, idx) => {
        const v = parseFloat(data['ec_' + idx]);
        if (isFinite(v)) newItems[ck] = v;
      });
      if (data.cname && data.cval !== '') newItems['custom:' + data.cname.trim()] = parseFloat(data.cval) || 0;
      if (!Object.keys(newItems).length) { toast('请至少填写一项数值', 'warn'); return false; }
      const obj = {
        id: editId || uid(), date: data.date, time: data.time, type: data.type, items: newItems,
        note: data.note, images: data.images, phaseId: data.phaseId, source: source || 'manual'
      };
      if (editId) { const i = S.labs.findIndex(x => x.id === editId); if (i > -1) S.labs[i] = obj; }
      else S.labs.push(obj);
      const an = analyzeLab(obj);
      const nbad = an.alerts.filter(a => a.level === 'danger' || a.level === 'warn').length;
      toast(nbad ? '已保存，注意：' + nbad + '项需要关注' : '已保存', nbad ? 'warn' : 'ok');
      if (!editId) setTimeout(() => { try { labDetailSheet(obj.id); } catch (_) { } }, 420);
    }
  });
}
Actions.labNew = () => openLabForm({}, null, [], 'manual', null, null, 0);
Actions.labVitals = () => openLabForm({}, null, [], 'manual', null, null, 4);

Actions.labCsv = () => {
  const rows = [['日期', '时间', '类型', '项目', '数值', '单位', '状态', '参考范围', '阶段', '备注']];
  [...S.labs].sort((a, b) => (a.date + '').localeCompare(b.date + '')).forEach(r => {
    const ph = getPhase(r.phaseId);
    for (const k of Object.keys(r.items)) {
      const st = statusOf(k, r.items[k]);
      rows.push([r.date, r.time || '', r.type, k.startsWith('custom:') ? k.slice(7) : REF[k] ? REF[k].name : k, r.items[k],
        REF[k] ? REF[k].unit : '', st ? (st.text || '正常') : '正常', st ? st.ref : '', ph ? ph.name : '', r.note || '']);
    }
  });
  if (rows.length === 1) { toast('暂无数据', 'warn'); return; }
  downloadFile('检查记录-' + todayStr() + '.csv', toCsv(rows), 'text/csv');
};

/* ---------- OCR 与直接粘贴文字 ---------- */
const ocrTmp = { imgs: [], text: '' };
Actions.labOcr = () => {
  ocrTmp.imgs = []; ocrTmp.text = '';
  openSheet('<div class="sheet-head"><b>拍照 / 粘贴识别化验单</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' +
    '<div class="rowgap"><button class="btn" type="button" data-act="ocrPasteMode">📋 粘贴微信/相册文字（最快）</button><button class="btn ghost" type="button" data-act="ocrCam">📷 拍照</button><button class="btn ghost" type="button" data-act="ocrPick">🖼 从相册选</button></div>' +
    '<p class="tiny muted" style="margin:6px 0 0">推荐优先用微信长按或手机相册提取化验单文字后点「粘贴微信/相册文字」，零等待秒填表；照片识别首次需联网加载模型。</p>' +
    '<div id="ocrPrev" class="strip" style="margin-top:10px"></div>' +
    '<div id="ocrProg" class="small muted" style="margin-top:8px"></div>' +
    '<div id="ocrTextWrap" style="display:none;margin-top:10px"><textarea id="ocrText" rows="9" class="inp" style="font-size:.84rem" placeholder="识别或粘贴的化验单文字在此，可手动修改"></textarea>' +
    '<div class="rowgap" style="margin-top:10px"><button class="btn" type="button" data-act="ocrParse">✨ 解析数值并填表</button></div>' +
    '<p class="tiny muted" style="margin-top:8px">识别仅供参考，保存前请务必逐项核对数值。</p></div></div>');
};
function ocrFromInput(cam) {
  mountFileInput(cam ? { accept: 'image/*', capture: 'environment' } : { accept: 'image/*' }, async inp => {
    const f = inp.files[0];
    if (!f) return;
    let url = await fileToDataUrl(f);
    if (f.size > 200 * 1024) { try { url = await compressImage(url); } catch (_) { } }
    ocrTmp.imgs.push(url);
    const pv = $('#ocrPrev');
    if (pv) pv.innerHTML = ocrTmp.imgs.map(u => '<img src="' + u + '">').join('');
    const prog = $('#ocrProg');
    if (prog) prog.textContent = '准备识别引擎…';
    try {
      const text = await ocrImage(url, (st, p) => { if (prog) prog.textContent = ocrStatusCN(st) + ' ' + Math.round((p || 0) * 100) + '%'; });
      ocrTmp.text = text;
      const w = $('#ocrTextWrap'), ta = $('#ocrText');
      if (w) w.style.display = 'block';
      if (ta) ta.value = text;
      if (prog) prog.textContent = '识别完成 ✓（引擎：' + (OCRS.lastEngine || 'OCR') + '）请核对后点"解析数值并填表"';
    } catch (e) {
      if (prog) prog.textContent = '❌ 识别超时或离线：请点上方"粘贴微信/相册文字"或手动录入。';
      const w = $('#ocrTextWrap');
      if (w) w.style.display = 'block';
    }
  });
}
Actions.ocrCam = () => ocrFromInput(true);
Actions.ocrPick = () => ocrFromInput(false);
Actions.ocrPasteMode = () => { const w = $('#ocrTextWrap'); if (w) { w.style.display = 'block'; $('#ocrText').focus(); } };
Actions.ocrParse = () => {
  const ta = $('#ocrText');
  if (!ta || !ta.value.trim()) { toast('请先识别或粘贴文字', 'warn'); return; }
  const r = parseLabText(ta.value);
  if (!Object.keys(r.items).length && !r.bp) { toast('没有解析出数值，可手动填表录入', 'warn'); }
  closeModal();
  setTimeout(() => openLabForm(r.items, r.bp, ocrTmp.imgs, 'ocr'), 220);
};
