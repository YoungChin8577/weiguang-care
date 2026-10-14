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
  if (k.some(x => ['TEMP', 'BP_SYS', 'HR', 'SPO2', 'WT'].includes(x))) return '体征';
  if (k.some(x => ['ALT', 'AST', 'CREA', 'BUN', 'GLU', 'K', 'NA'].includes(x))) return '肝肾功能';
  if (k.some(x => ['WBC', 'NEUT', 'PLT', 'HGB', 'RBC'].includes(x))) return '血常规';
  return '其他';
}

function renderLabs() {
  const asc = [...S.labs].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const desc = asc.slice().reverse();
  let html = '';

  /* OCR 录入入口 */
  html += card('📸 拍照识别录入',
    '<p class="small muted" style="margin:0 0 10px">拍摄化验单/检查报告，自动识别数值并对照参考范围。识别后请逐项核对再保存。</p>' +
    '<div class="rowgap"><button class="btn" data-act="labOcr">📷 拍照/选图识别</button><button class="btn ghost" data-act="labNew">✍️ 手动录入</button>' +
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
    html += card('📈 趋势追踪 · ' + esc(rf.name) + '（' + esc(rf.unit) + '）',
      chipBar(topKeys.map(k => '<span class="chip' + (k === LM.trendKey ? ' on' : '') + '" data-act="labTrend" data-k="' + k + '">' + esc(REF[k].name) + '</span>').join(''),
        { key: 'labs.trend', collapse: true, style: 'margin-bottom:8px' }) +
      svgLineChart(pts, { lo: rf.lo, hi: rf.hi }, rf.unit) +
      '<p class="tiny muted" style="margin:6px 0 0">绿色带为参考区间 ' + rf.lo + ' ~ ' + rf.hi + '；红点=危急，橙点=异常。人工录入数据请以化验单为准。</p>');
  }

  /* 记录列表 */
  html += '<div class="sec-title">检查记录 <span class="more"><span class="card-a link" data-act="labCmpMode">' + (LM.cmp ? '取消对比' : '选择对比') + '</span>' +
    (LM.cmp && LM.sel.length >= 2 ? ' · <span class="card-a link" data-act="labCmpRun">开始对比(' + LM.sel.length + ')</span>' : '') + '</span></div>';
  if (LM.cmp) html += '<p class="tiny muted" style="margin:0 0 8px">已选 ' + LM.sel.length + '/4 条，点记录行勾选（最早的一条为对比基准）</p>';
  if (!desc.length) {
    html += card('', emptyBox('🩸', '还没有检查记录，拍一张化验单开始吧', '<button class="btn mini" data-act="labOcr">📷 拍照识别</button>'));
  } else {
    html += card('', desc.map(r => {
      const an = analyzeLab(r);
      const worst = an.alerts.reduce((m, a) => ({ danger: 3, warn: 2, info: 1, tmz: 0 }[a.level] || 0) > m ? ({ danger: 3, warn: 2, info: 1, tmz: 0 }[a.level] || 0) : m, 0);
      const checked = LM.sel.includes(r.id);
      const warnChip = worst >= 3 ? '<span class="chip red">🚨 有急症提醒</span>' : worst === 2 ? '<span class="chip amber">⚠️ ' + an.alerts.filter(a => a.level === 'warn' || a.level === 'danger').length + '项异常</span>' : '';
      return '<div class="item" data-act="labDetail" data-id="' + r.id + '">' +
        '<span class="ic">🩸</span><div class="bd"><div class="tt"><span class="tag ' + typeTagClass(r.type === '体征' ? '其他' : '门诊') + '">' + esc(r.type || '检查') + '</span> ' + fmtDay(r.date) + ' ' + (r.time || '') + ' ' + warnChip + (r.source === 'ocr' ? '<span class="tiny muted">OCR</span>' : '') + '</div>' +
        '<div class="sub">' + labSummaryText(r) + (r.phaseId ? ' · ' : ' ') + '</div>' + phaseTag(r.phaseId) + '</div>' +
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
    render(); return;
  }
  const an = analyzeLab(rec);
  let body = '<div class="small muted" style="margin-bottom:8px">' + esc(rec.date) + ' ' + (rec.time || '') + ' · ' + esc(rec.type || '') + (rec.source === 'ocr' ? ' · OCR录入' : '') + '</div>';
  const items = rec.items || {};
  const custom = Object.keys(items).filter(k => k.startsWith('custom:'));
  const refKeys = Object.keys(items).filter(k => !k.startsWith('custom:'));
  if (refKeys.length) {
    body += '<table class="tb"><tr><th>项目</th><th>数值</th><th>参考</th><th>状态</th></tr>' +
      refKeys.map(k => {
        const st = statusOf(k, items[k]);
        return '<tr><td>' + esc(REF[k] ? REF[k].name : k) + '</td><td class="num">' + items[k] + (REF[k] ? ' <span class="tiny muted">' + REF[k].unit + '</span>' : '') + '</td>' +
          '<td class="tiny muted">' + (st ? st.ref : '-') + '</td><td class="st-' + (st ? st.level : 'ok') + '">' + (st && st.text ? st.text : '正常') + '</td></tr>';
      }).join('') + '</table>';
  }
  if (custom.length) body += '<table class="tb" style="margin-top:6px">' + custom.map(k => '<tr><td>' + esc(k.slice(7)) + '</td><td class="num">' + items[k] + '</td><td colspan="2" class="tiny muted">自定义</td></tr>').join('') + '</table>';
  if (an.tmz) body += '<div class="alert tmz" style="margin-top:10px"><span class="em">💊</span><div><b>替莫唑胺血象参考：' + esc(an.tmz.cond) + '</b>' + esc(an.tmz.dose) + '<br><span class="tiny">' + esc(an.tmz.note) + '</span></div></div>';
  an.alerts.forEach(a => { body += '<div class="alert ' + a.level + '"><span class="em">' + (a.level === 'danger' ? '🚨' : a.level === 'warn' ? '⚠️' : '💡') + '</span><div><b>' + esc(a.title) + '</b>' + esc(a.advice) + '</div></div>'; });
  /* 化疗症状应对参考（骨髓抑制/肝损）：按数值自动分级给出用药与就医提示 */
  body += chmoResponseHtml(rec.items || {});
  if (an.alerts.length || an.tmz) body += '<p class="tiny muted">' + esc(DISCLAIMER) + '</p>';
  if (rec.note) body += '<p class="small" style="margin-top:8px">📝 ' + esc(rec.note) + '</p>';
  if ((rec.images || []).length) body += '<div style="margin-top:8px">' + imgStrip(rec.images) + '</div>';
  body += '<div class="rowgap" style="margin-top:12px"><button class="btn ghost" data-act="labEdit" data-id="' + rec.id + '">编辑</button><button class="btn plain" data-act="labDel" data-id="' + rec.id + '">删除</button></div>';
  openSheet('<div class="sheet-head"><b>检查详情</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' + body + '</div>');
};
Actions.labEdit = el => {
  const rec = byId(S.labs, el.dataset.id);
  if (!rec) return;
  closeModal();
  openLabForm(rec.items, rec.bp, rec.images, rec.source, rec.id, rec);
};
Actions.labDel = el => {
  closeModal();
  confirmSheet('确定删除这条检查记录吗？', () => { delById(S.labs, el.dataset.id); save(); render(); toast('已删除'); });
};
Actions.labTrend = el => { LM.trendKey = el.dataset.k; render(); };
Actions.labCmpMode = () => { LM.cmp = !LM.cmp; LM.sel = []; render(); };
Actions.labCmpRun = () => {
  const recs = LM.sel.map(id => byId(S.labs, id)).filter(Boolean)
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  if (recs.length < 2) { toast('请至少选2条', 'warn'); return; }
  const keys = [];
  for (const g of LAB_GROUPS) for (const k of g.keys) if (recs.some(r => r.items[k] != null)) keys.push(k);
  recs.forEach(r => Object.keys(r.items).forEach(k => { if (!keys.includes(k)) keys.push(k); }));
  let tb = '<div style="overflow-x:auto"><table class="tb"><tr><th>项目（参考范围）</th>' + recs.map(r => '<th>' + fmtDay(r.date) + '</th>').join('') + '</tr>';
  for (const k of keys) {
    const nm = k.startsWith('custom:') ? k.slice(7) : REF[k] ? REF[k].name + '<br><span class="tiny muted">' + REF[k].unit + ' ' + REF[k].lo + '~' + REF[k].hi + '</span>' : k;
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

/* ---------- 录入表单 ---------- */
function labItemField(k, val) {
  const r = REF[k];
  return { key: 'i_' + k, label: r.name + '（' + r.unit + '）', type: 'number', value: val != null ? val : '', hint: '参考 ' + r.lo + ' ~ ' + r.hi };
}
/* 化验录入表单：分组折叠
   原实现把 5 个分组 20+ 项全部平铺 → 实测 32 个输入框、3427px（约 3.7 屏），
   而家属通常只记 WBC/NEUT/PLT/HGB 四项，找字段的成本过高。
   改为：血常规默认展开，其余分组折叠；**若该组已有值（OCR 预填/编辑旧记录）则自动展开**，
   以免用户在"逐项核对"时漏掉被折叠起来的识别结果。 */
function openLabForm(items, bp, images, source, editId, rec) {
  items = items || {};
  if (bp) { items.BP_SYS = items.BP_SYS || bp.sys; items.BP_DIA = items.BP_DIA || bp.dia; }
  const groupHasValue = g => g.keys.some(k => items[k] != null && items[k] !== '');
  const fields = [];
  if (source === 'ocr') fields.push({ type: 'hint', label: '以下数值按OCR识别结果预填，<b>请逐项核对</b>后再保存（已识别到的分组会自动展开）。' });
  fields.push({ type: 'collapse', label: '基本信息', open: true });
  fields.push({ key: 'date', label: '日期', type: 'date', value: rec ? rec.date : todayStr(), required: true });
  fields.push({ key: 'time', label: '时间', type: 'time', value: rec ? rec.time : nowTime() });
  fields.push({ key: 'type', label: '记录类型', type: 'select', options: tagOptions('labTypes', rec && rec.type), value: rec ? rec.type : guessLabType(items), hint: '类型可自定义：「我的 → 标签管理 → 检查记录类型」' });
  fields.push({ key: 'phaseId', label: '所属治疗阶段', type: 'select', options: phaseOptions(), value: rec ? rec.phaseId : (activePhase() || {}).id || '' });
  LAB_GROUPS.forEach((g, gi) => {
    fields.push({ type: 'collapse', label: g.name + (groupHasValue(g) ? '（已填 ' + g.keys.filter(k => items[k] != null && items[k] !== '').length + ' 项）' : ''), open: gi === 0 || groupHasValue(g) });
    for (const k of g.keys) fields.push(labItemField(k, items[k]));
  });
  /* 末组（自定义项 / 备注 / 照片）仅在已有内容时展开：
     OCR 录入带图、或编辑旧记录带备注时自动展开，避免识别结果被折叠藏起来。 */
  fields.push({ type: 'collapse', label: '自定义项目 · 备注 · 照片', open: !!((images || []).length || (rec && rec.note)) });
  fields.push({ key: 'cname', label: '自定义项目名称', type: 'text', placeholder: '如：铁蛋白' });
  fields.push({ key: 'cval', label: '自定义项目数值', type: 'number' });
  fields.push({ key: 'note', label: '备注', type: 'textarea', value: rec ? rec.note : '', placeholder: '如：空腹/感冒中/输血后' });
  fields.push({ key: 'images', label: '化验单/报告照片', type: 'images', value: images || [] });
  openForm({
    title: editId ? '编辑检查记录' : '录入检查记录', fields,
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
      /* 录入后自动弹出详情与针对性应对参考 */
      if (!editId) setTimeout(() => { try { labDetailSheet(obj.id); } catch (_) { } }, 420);
    }
  });
}
Actions.labNew = () => openLabForm({}, null, [], 'manual');
Actions.labVitals = () => openLabForm({ TEMP: '', BP_SYS: '', BP_DIA: '', HR: '', SPO2: '', WT: '' }, null, [], 'manual');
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

/* ---------- OCR ---------- */
const ocrTmp = { imgs: [], text: '' };
Actions.labOcr = () => {
  ocrTmp.imgs = []; ocrTmp.text = '';
  openSheet('<div class="sheet-head"><b>拍照识别 · 化验单/报告</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' +
    '<div class="rowgap"><button class="btn" type="button" data-act="ocrCam">📷 拍照</button><button class="btn ghost" type="button" data-act="ocrPick">🖼 从相册选</button><button class="btn plain" type="button" data-act="ocrPasteMode">📋 直接粘贴文字</button></div>' +
    '<div id="ocrPrev" class="strip" style="margin-top:10px"></div>' +
    '<div id="ocrProg" class="small muted" style="margin-top:8px"></div>' +
    '<div id="ocrTextWrap" style="display:none;margin-top:10px"><textarea id="ocrText" rows="9" style="width:100%;border:1.5px solid #dde4e2;border-radius:11px;padding:10px;font-size:13px" placeholder="识别/粘贴的文字在此，可手动修改"></textarea>' +
    '<div class="rowgap" style="margin-top:10px"><button class="btn" type="button" data-act="ocrParse">✨ 解析数值并填表</button></div>' +
    '<p class="tiny muted" style="margin-top:8px">识别仅供参考，保存前请务必逐项核对数值。首次使用会自动下载高精度中文识别模型（约20~40MB，缓存后可离线使用）；识别不理想时可点"直接粘贴文字"，解析器对错字有纠错能力。</p></div></div>');
};
function ocrFromInput(cam) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  if (cam) inp.capture = 'environment';
  inp.onchange = async () => {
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
      if (prog) prog.textContent = '识别完成 ✓（引擎：' + (OCRS.lastEngine || 'OCR') + '）请核对下方文字后点"解析数值并填表"';
    } catch (e) {
      if (prog) prog.textContent = '❌ 识别失败（可能未联网）。可点"直接粘贴文字"手动录入，或稍后再试。';
      const w = $('#ocrTextWrap');
      if (w) w.style.display = 'block';
    }
  };
  inp.click();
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
