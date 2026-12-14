'use strict';
/* ============ 资料库（病历照片/文件存储） ============ */
Routes.files = { title: '资料库', tab: 'records', back: true, render: renderFiles };
const FL = { kind: '' };
const FILE_ICONS = { 病历: '📋', 检查报告: '🩻', 影像资料: '🎞️', 出院小结: '📄', 发票收据: '🧾', 证件: '🪪', 其他: '📁' };
function fileIcon(kind) { return FILE_ICONS[kind] || '📁'; }

function renderFiles() {
  let list = [...S.files].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (FL.kind) list = list.filter(x => x.kind === FL.kind);
  let html = '';
  html += card('📁 电子资料存档',
    '<p class="small muted" style="margin:0 0 10px">门诊病历、出院小结、检查报告、影像光盘封面、发票…拍照或上传文件（支持 PDF），按阶段分类保存，换手机前记得导出备份。</p>' +
    '<div class="rowgap"><button class="btn" data-act="fileNew">＋ 上传/拍照</button></div>');
  html += chipBar('<span class="chip' + (FL.kind === '' ? ' on' : '') + '" data-act="fileFilter" data-id="">全部(' + S.files.length + ')</span>' +
    tagNames('fileKinds').map(k => { const n = S.files.filter(x => x.kind === k).length; return n ? '<span class="chip' + (FL.kind === k ? ' on' : '') + '" data-act="fileFilter" data-id="' + esc(k) + '">' + fileIcon(k) + ' ' + esc(k) + '(' + n + ')</span>' : ''; }).join(''),
    { key: 'files.kinds', collapse: true, style: 'margin-bottom:10px' });
  html += list.length ? card('', list.map(x => {
    const thumb = (x.images || [])[0];
    const isImg = typeof thumb === 'string' && thumb.startsWith('data:image');
    return '<div class="item" data-act="fileDetail" data-id="' + x.id + '">' +
      (isImg ? '<span class="ic"><img src="' + thumb + '" style="width:44px;height:44px;object-fit:cover;border-radius:9px"></span>' : '<span class="ic">' + (thumb ? '📄' : fileIcon(x.kind)) + '</span>') +
      '<div class="bd"><div class="tt">' + esc(x.name) + '</div><div class="sub">' + fileIcon(x.kind) + ' ' + esc(x.kind) + ' · ' + fmtDay(x.date) + ' · ' + (x.images || []).length + '个文件</div>' +
      (x.note ? '<div class="sub">' + esc(x.note).slice(0, 40) + '</div>' : '') + phaseTag(x.phaseId) + '</div><span class="rt">›</span></div>';
  }).join('')) : card('', emptyBox('📁', '还没有资料，拍一张病历试试', '<button class="btn mini" data-act="fileNew">＋ 上传/拍照</button>'));
  return html;
}
Actions.fileFilter = el => { FL.kind = el.dataset.id; render({ keepScroll: true }); };
Actions.fileNew = () => {
  openForm({
    title: '上传资料',
    fields: [
      { key: 'name', label: '资料名称', type: 'text', required: true, placeholder: '如：2026-08-15门诊病历' },
      { key: 'kind', label: '分类', type: 'select', options: tagOptions('fileKinds', null), value: tagNames('fileKinds')[0] || '其他', hint: '分类可自定义：「我的 → 标签管理 → 资料库分类」' },
      { key: 'date', label: '日期', type: 'date', value: todayStr() },
      { key: 'phaseId', label: '所属治疗阶段', type: 'select', options: phaseOptions(), value: (activePhase() || {}).id || '' },
      { key: 'images', label: '照片/文件（支持多张，PDF亦可）', type: 'images', value: [] },
      { key: 'note', label: '备注', type: 'textarea', rows: 2, value: '' }
    ],
    onSubmit: d => {
      if (!d.images.length) { toast('请至少添加一张照片或文件', 'warn'); return false; }
      S.files.push({ id: uid(), name: d.name.trim(), kind: d.kind, date: d.date, phaseId: d.phaseId, images: d.images, note: d.note });
    }
  });
};
Actions.fileDetail = el => {
  const x = byId(S.files, el.dataset.id);
  if (!x) return;
  let body = '<table class="tb"><tr><th style="width:30%">分类</th><td>' + (FILE_ICONS[x.kind] || '') + ' ' + esc(x.kind) + '</td></tr>' +
    '<tr><th>日期</th><td>' + esc(x.date || '') + '</td></tr>' +
    (getPhase(x.phaseId) ? '<tr><th>阶段</th><td>' + phaseTag(x.phaseId) + '</td></tr>' : '') +
    (x.note ? '<tr><th>备注</th><td>' + esc(x.note) + '</td></tr>' : '') + '</table>';
  (x.images || []).forEach((u, i) => {
    if (typeof u === 'string' && u.startsWith('data:image')) body += '<div style="margin-top:10px"><img src="' + u + '" style="width:100%;border-radius:12px;border:1px solid var(--line);cursor:pointer" data-act="lb" data-s="fd' + x.id + '" data-i="' + i + '"></div>';
    else body += '<div class="rowgap" style="margin-top:10px"><button type="button" class="btn ghost" data-act="fileDl" data-id="' + x.id + '" data-i="' + i + '">⬇️ 打开/下载文件 ' + (i + 1) + '</button></div>';
  });
  stripMap['fd' + x.id] = x.images || [];
  body += '<div class="rowgap" style="margin-top:12px">' +
    '<button class="btn" data-act="fileOcr" data-id="' + x.id + '">🔍 OCR提取文字</button>' +
    '<button class="btn ghost" data-act="fileEdit" data-id="' + x.id + '">编辑</button>' +
    '<button class="btn plain" data-act="fileDel" data-id="' + x.id + '">删除</button></div>' +
    '<div id="fileOcrOut" style="margin-top:10px"></div>';
  openSheet('<div class="sheet-head"><b>' + esc(x.name) + '</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' + body + '</div>');
};
Actions.fileDl = async el => {
  const x = byId(S.files, el.dataset.id);
  const u = x && (x.images || [])[+el.dataset.i];
  if (!u) return;
  const m = /^data:([^;]+);/.exec(u);
  const ext = m && m[1] === 'application/pdf' ? 'pdf' : ((m && m[1].split('/')[1]) || 'bin').replace(/[^a-z0-9]/gi, '');
  const fname = (x.name || '资料') + '-' + ((+el.dataset.i) + 1) + '.' + ext;
  if (typeof isNativeApp === 'function' && isNativeApp() && typeof nativeShareDataUrl === 'function') {
    await nativeShareDataUrl(fname, u);
    return;
  }
  const a = document.createElement('a');
  a.href = u; a.download = fname;
  document.body.appendChild(a); a.click();
  setTimeout(() => a.remove(), 1000);
};
Actions.fileOcr = el => {
  const x = byId(S.files, el.dataset.id);
  const img = (x.images || []).find(u => typeof u === 'string' && u.startsWith('data:image'));
  const out = $('#fileOcrOut');
  if (!img) { toast('没有可识别的图片', 'warn'); return; }
  out.innerHTML = '<div class="alert info"><span class="em">⏳</span><div id="fileOcrProg">准备识别引擎…（首次需联网下载模型）</div></div>';
  ocrImage(img, (st, p) => { const pr = $('#fileOcrProg'); if (pr) pr.textContent = ocrStatusCN(st) + ' ' + Math.round((p || 0) * 100) + '%'; })
    .then(t => {
      out.innerHTML = '<div class="fhead" style="margin-left:0">识别结果（可复制保存）</div><textarea id="fileOcrText" rows="8" class="inp" style="font-size:.84rem">' + esc(t) + '</textarea>' +
        '<div class="rowgap" style="margin-top:8px"><button class="btn" data-act="fileOcrSave" data-id="' + x.id + '">存入备注</button><button class="btn ghost" data-act="fileOcrCopy">复制</button></div>';
    })
    .catch(() => { out.innerHTML = '<div class="alert warn"><span class="em">⚠️</span><div>识别失败（可能未联网），请稍后再试。</div></div>'; });
};
Actions.fileOcrSave = el => {
  const x = byId(S.files, el.dataset.id);
  const ta = $('#fileOcrText');
  if (!x || !ta) return;
  x.note = (x.note ? x.note + '\n' : '') + ta.value.trim();
  save(); toast('已存入备注');
};
Actions.fileOcrCopy = () => { const ta = $('#fileOcrText'); if (ta) copyText(ta.value); };
Actions.fileEdit = el => {
  const x = byId(S.files, el.dataset.id);
  if (!x) return;
  closeModal();
  setTimeout(() => {
    openForm({
      title: '编辑资料',
      fields: [
        { key: 'name', label: '资料名称', type: 'text', value: x.name, required: true },
        { key: 'kind', label: '分类', type: 'select', options: tagOptions('fileKinds', x.kind), value: x.kind },
        { key: 'date', label: '日期', type: 'date', value: x.date },
        { key: 'phaseId', label: '所属治疗阶段', type: 'select', options: phaseOptions(), value: x.phaseId || '' },
        { key: 'images', label: '照片/文件', type: 'images', value: x.images || [] },
        { key: 'note', label: '备注', type: 'textarea', rows: 2, value: x.note || '' }
      ],
      onSubmit: d => {
        const i = S.files.findIndex(y => y.id === x.id);
        if (i > -1) S.files[i] = { ...x, name: d.name.trim(), kind: d.kind, date: d.date, phaseId: d.phaseId, images: d.images, note: d.note };
      }
    });
  }, 200);
};
Actions.fileDel = el => {
  closeModal();
  confirmSheet('确定删除该资料吗？', () => { delById(S.files, el.dataset.id); save(); render({ keepScroll: true }); toast('已删除'); });
};
