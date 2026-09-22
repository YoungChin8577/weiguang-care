'use strict';
/* ============ 患者端：提示卡 / 安抚模式 / 记忆守护 / 日程编辑 ============ */
Routes.patient = { title: '患者端', tab: 'patient', render: renderPatient };
Routes.memory = { title: '记忆守护', tab: 'patient', back: true, render: renderMemory };
let pcTimer = null, pcSoothTimer = null, soothTimer = null;

function renderPatient() {
  const p = S.patient || {};
  const ap = activePhase();
  const id = (S.memory && S.memory.identity) || {};
  let html = '';
  /* 患者信息 */
  html += '<div class="idcard"><div class="nm">' + (p.name ? esc(p.name) : '点击完善患者档案') + (p.birth ? ' <span style="font-size:13px;font-weight:400;opacity:.85">' + esc(p.birth) + '</span>' : '') + '</div>' +
    (p.diagnosis ? '<div class="ln"><b>诊断</b>' + esc(p.diagnosis) + '</div>' : '') +
    (ap ? '<div class="ln"><b>阶段</b>' + esc(ap.name) + '</div>' : '') +
    (id.contactName || id.contactPhone ? '<div class="ln"><b>紧急联系</b>' + esc((id.contactName || '') + ' ' + (id.contactPhone || '')) + '</div>' : '') + '</div>';
  html += '<div style="height:12px"></div>';

  /* 每日提示卡 */
  html += card('🌟 每日提示卡',
    '<p class="small muted" style="margin:0 0 10px">给患者看的大字卡片：吃饭、吃药、睡觉、活动一项项勾选；含下一颗药提醒与紧急联系，可全屏展示或打印贴在床头。</p>' +
    '<div class="rowgap"><button class="btn" data-act="pcOpen" style="flex:1">🌟 打开提示卡</button><button class="btn ghost" data-act="pcPrint">🖨️ 打印</button></div>');
  /* 安抚模式 */
  html += card('🌊 安抚模式',
    '<p class="small muted" style="margin:0 0 10px">患者烦躁、谵妄或睡前焦虑时使用：跟随光圈慢慢呼吸，配安心语句，帮助平静下来。</p>' +
    '<div class="rowgap"><button class="btn" data-act="soothOpen" style="flex:1">🌊 开始安抚</button></div>');
  /* 记忆守护 */
  html += '<div class="sec-title">记忆守护（应对失忆/走失）</div>';
  html += card('',
    '<div class="setrow" data-act="goto" data-view="memory"><span class="ic">🧠</span><div class="bd"><div class="tt">应急身份卡 + 重要物品登记</div><div class="sub">' +
    (id.name ? '已建档：' + esc(id.name) + ' · 联系人' + esc(id.contactName || '未填') : '记录身份信息、住址、紧急联系人与重要物品位置，可打印随身携带') + '</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="pcPrintMem"><span class="ic">🖨️</span><div class="bd"><div class="tt">打印随身应急卡</div><div class="sub">放在口袋/挂脖，走失时他人可协助联系家人</div></div><span class="ar">›</span></div>');
  /* 今日日程编辑 */
  const sched = [...(S.schedule || [])].sort((a, b) => a.time.localeCompare(b.time));
  html += '<div class="sec-title">今日日程（提示卡内容）<span class="more"><span class="card-a link" data-act="schedNew">＋ 添加</span></span></div>';
  html += card('', sched.length ? sched.map(x =>
    '<div class="item"><span class="ic">' + (x.icon || '📌') + '</span><div class="bd"><div class="tt" style="' + (x.on === false ? 'opacity:.45' : '') + '">' + esc(x.title) + '</div><div class="sub">' + x.time + (x.on === false ? ' · 已停用' : '') + '</div></div>' +
    '<span class="rt"><span class="rowgap"><button class="chip" data-act="schedEdit" data-id="' + x.id + '">改</button><button class="chip" data-act="schedToggle" data-id="' + x.id + '">' + (x.on === false ? '启用' : '停用') + '</button></span></span></div>').join('')
    : emptyBox('🗓', '添加吃饭、吃药、睡觉、活动等日常提醒'));
  return html;
}
Actions.schedNew = () => openSchedForm(null);
Actions.schedEdit = el => openSchedForm(byId(S.schedule, el.dataset.id));
Actions.schedToggle = el => {
  const x = byId(S.schedule, el.dataset.id);
  if (!x) return;
  x.on = x.on === false;
  save(); render();
};
function openSchedForm(x) {
  const isEdit = !!x;
  x = x || {};
  openForm({
    title: isEdit ? '编辑日程' : '添加日程',
    fields: [
      { key: 'icon', label: '图标（一个emoji）', type: 'text', value: x.icon || '📌', placeholder: '🍚 / 💊 / 🛏️ / 🚶' },
      { key: 'time', label: '时间', type: 'time', value: x.time || '08:00', required: true },
      { key: 'title', label: '事项', type: 'text', value: x.title, required: true, placeholder: '如：吃早餐 / 早晨的药 / 散步' }
    ],
    onSubmit: d => {
      if (isEdit) {
        x.icon = d.icon; x.time = d.time; x.title = d.title.trim();
      } else {
        S.schedule.push({ id: uid(), icon: d.icon || '📌', time: d.time, title: d.title.trim(), on: true });
      }
    }
  });
}

/* ---------- 每日提示卡（全屏） ---------- */
Actions.pcOpen = () => {
  const root = $('#overlay-root');
  root.innerHTML = '<div id="pcard" class="ov on"><button class="pc-close" data-act="pcClose" type="button">✕</button><div id="pcInner"></div></div>';
  pcRender();
  clearInterval(pcTimer); clearInterval(pcSoothTimer);
  pcTimer = setInterval(pcRender, 30000);
  const msgs = S.soothing && S.soothing.length ? S.soothing : DEFAULT_SOOTHING;
  let mi = Math.floor(Math.random() * msgs.length);
  const el = () => $('#pcSooth');
  if (el()) el().textContent = msgs[mi];
  pcSoothTimer = setInterval(() => { mi = (mi + 1) % msgs.length; const e = el(); if (e) { e.style.opacity = 0; setTimeout(() => { e.textContent = msgs[mi]; e.style.opacity = 1; }, 500); } else clearInterval(pcSoothTimer); }, 9000);
};
Actions.pcClose = () => {
  $('#overlay-root').innerHTML = '';
  clearInterval(pcTimer); clearInterval(pcSoothTimer);
};
function pcNextMed() {
  const t = todayStr(), now = nowTime();
  const plan = todayMedPlan();
  const next = plan.find(x => !x.status && x.time >= now) || plan.find(x => !x.status);
  if (!next) return plan.length ? '💊 今天的药都吃完啦，真棒！' : '';
  return '💊 ' + next.time + ' 该吃 ' + next.m.name + (next.m.dose ? '（' + next.m.dose + '）' : '');
}
function pcRender() {
  const el = $('#pcInner');
  if (!el) return;
  const now = new Date();
  const t = todayStr();
  const ap = activePhase();
  const id = (S.memory && S.memory.identity) || {};
  const ck = S.checkins[t] || {};
  const sched = (S.schedule || []).filter(x => x.on !== false).sort((a, b) => a.time.localeCompare(b.time));
  let html = '<div class="pc-clock" id="pcClock">' + nowTime() + '</div>' +
    '<div class="pc-date">' + fmtDate(t) + ' ' + weekday(t) + '</div>' +
    (ap ? '<div class="pc-phase"><span>' + esc(ap.name) + (ap.start ? ' · 第' + (daysBetween(ap.start, t) + 1) + '天' : '') + '</span></div>' : '');
  const nx = pcNextMed();
  if (nx) html += '<div class="pc-sec"><h3>接下来</h3><div class="pc-row"><span class="n">' + esc(nx) + '</span></div></div>';
  html += '<div class="pc-sec"><h3>今天的安排</h3>' + sched.map(x => {
    const done = !!ck[x.id];
    return '<div class="pc-row' + (done ? ' done' : '') + '" data-act="pcCk" data-id="' + x.id + '"><span class="t">' + x.time + '</span><span class="ic">' + (x.icon || '📌') + '</span><span class="n">' + esc(x.title) + '</span><span class="ck">' + (done ? '✓' : '') + '</span></div>';
  }).join('') + '</div>';
  html += '<button class="pc-safe" data-act="pcSafe" type="button">🤍 我很安全</button>';
  const ems = [];
  if (id.contactName && id.contactPhone) ems.push({ n: id.contactName, p: id.contactPhone });
  if (id.contactName2 && id.contactPhone2) ems.push({ n: id.contactName2, p: id.contactPhone2 });
  html += '<div class="pc-sec"><h3>联系家人</h3><div class="pc-em">' + ems.map(x => '<a href="tel:' + esc(x.p) + '">📞 ' + esc(x.n) + '</a>').join('') + '</div>' +
    (id.address ? '<div class="pc-date" style="margin-top:8px;font-size:13px">🏠 ' + esc(id.address) + '</div>' : '') +
    (id.allergy ? '<div class="pc-date" style="margin-top:4px;font-size:13px">⚠️ 过敏：' + esc(id.allergy) + '</div>' : '') + '</div>';
  html += '<div class="pc-sooth" id="pcSooth"></div>';
  el.innerHTML = html;
}
Actions.pcCk = el => {
  const t = todayStr();
  S.checkins[t] = S.checkins[t] || {};
  const id = el.dataset.id;
  if (S.checkins[t][id]) delete S.checkins[t][id]; else S.checkins[t][id] = true;
  save(); pcRender();
};
Actions.pcSafe = el => {
  const msgs = S.soothing && S.soothing.length ? S.soothing : DEFAULT_SOOTHING;
  const msg = msgs[Math.floor(Math.random() * msgs.length)];
  el.textContent = '💛 ' + msg;
  el.style.boxShadow = '0 0 60px rgba(245,158,11,.9)';
  setTimeout(() => { el.textContent = '🤍 我很安全'; el.style.boxShadow = '0 0 34px rgba(245,158,11,.5)'; }, 3500);
};
function doPrint(html) { $('#printArea').innerHTML = html; window.print(); }
Actions.pcPrint = () => {
  const t = todayStr();
  const id = (S.memory && S.memory.identity) || {};
  const sched = (S.schedule || []).filter(x => x.on !== false).sort((a, b) => a.time.localeCompare(b.time));
  const plan = todayMedPlan();
  doPrint('<div class="prt-title">我的今日提示卡</div>' +
    '<div class="prt-row"><span>日期</span><b>' + esc(t) + ' ' + weekday(t) + '</b></div>' +
    sched.map(x => '<div class="prt-row"><span>' + x.time + '</span><b>' + esc(x.title) + '</b></div>').join('') +
    (plan.length ? '<div class="prt-title" style="font-size:17px;margin-top:16px">今天要吃的药</div>' + plan.map(x => '<div class="prt-row"><span>' + x.time + '</span><b>' + esc(x.m.name) + ' ' + esc(x.m.dose || '') + '</b></div>').join('') : '') +
    ((id.contactName || id.contactPhone) ? '<div class="prt-title" style="font-size:17px;margin-top:16px">家人电话</div><div class="prt-row"><span>' + esc(id.contactName || '') + '</span><b>' + esc(id.contactPhone || '') + '</b></div>' +
    (id.contactName2 ? '<div class="prt-row"><span>' + esc(id.contactName2) + '</span><b>' + esc(id.contactPhone2 || '') + '</b></div>' : '') : '') +
    '<p class="prt-tip">胶友互助 · 微光同行病友群工具 · 提示卡仅供参考，用药请遵医嘱</p>');
};

/* ---------- 安抚模式 ---------- */
Actions.soothOpen = () => {
  const root = $('#overlay-root');
  root.innerHTML = '<style>@keyframes breatheA{0%{transform:scale(.62)}40%{transform:scale(1.05)}100%{transform:scale(.62)}}</style>' +
    '<div id="soothe" class="ov on"><button class="pc-close" data-act="soothClose" type="button">✕</button>' +
    '<div class="ck2" id="soothClock">' + nowTime() + '</div>' +
    '<div class="br" id="soothBr">准备…</div>' +
    '<div class="ph" id="soothPh"></div>' +
    '<div class="tiny" style="color:#7fa8a2;margin-top:20px">跟着光圈呼吸 · 吸气4秒 · 呼气6秒</div></div>';
  const br = $('#soothBr'), ph = $('#soothPh');
  const msgs = S.soothing && S.soothing.length ? S.soothing : DEFAULT_SOOTHING;
  let phase = 0, mi = Math.floor(Math.random() * msgs.length);
  ph.textContent = msgs[mi];
  clearInterval(soothTimer); clearInterval(pcSoothTimer);
  const cycle = () => {
    phase = (phase + 1) % 2;
    br.textContent = phase ? '呼…气' : '吸…气';
    br.style.animation = 'none'; void br.offsetWidth;
    br.style.animation = 'breatheA ' + (phase ? '6s' : '4s') + ' ease-in-out';
  };
  br.textContent = '吸…气';
  br.style.animation = 'breatheA 4s ease-in-out';
  soothTimer = setInterval(cycle, phase === 0 ? 4000 : 6000);
  soothTimer = setInterval(cycle, 5000); /* 简化：5秒切换 */
  pcSoothTimer = setInterval(() => { mi = (mi + 1) % msgs.length; ph.style.opacity = 0; setTimeout(() => { ph.textContent = msgs[mi]; ph.style.opacity = 1; }, 600); }, 9000);
  const ck2 = setInterval(() => { const e = $('#soothClock'); if (e) e.textContent = nowTime(); else clearInterval(ck2); }, 30000);
};
Actions.soothClose = () => {
  $('#overlay-root').innerHTML = '';
  clearInterval(soothTimer); clearInterval(pcSoothTimer);
};

/* ---------- 记忆守护 ---------- */
function renderMemory() {
  const id = (S.memory && S.memory.identity) || {};
  const items = (S.memory && S.memory.items) || [];
  let html = card('🧠 应急身份卡',
    '<p class="small muted" style="margin:0 0 10px">患者可能出现的失忆、走失情况：这张卡写清"我是谁、家在哪、联系谁、对什么过敏"，可打印随身携带。</p>' +
    '<div class="idcard"><div class="nm">' + esc(id.name || '未填写') + '</div>' +
    (id.birth ? '<div class="ln"><b>出生</b>' + esc(id.birth) + (id.blood ? ' · 血型' + esc(id.blood) : '') + '</div>' : id.blood ? '<div class="ln"><b>血型</b>' + esc(id.blood) + '</div>' : '') +
    (id.address ? '<div class="ln"><b>家在</b>' + esc(id.address) + '</div>' : '') +
    (id.diagnosis ? '<div class="ln"><b>病情</b>' + esc(id.diagnosis) + '</div>' : '') +
    (id.allergy ? '<div class="ln"><b>过敏</b>' + esc(id.allergy) + '</div>' : '') +
    (id.contactName ? '<div class="ln"><b>联系</b>' + esc(id.contactName) + ' ' + esc(id.contactPhone || '') + '</div>' : '') +
    (id.contactName2 ? '<div class="ln"><b>联系</b>' + esc(id.contactName2) + ' ' + esc(id.contactPhone2 || '') + '</div>' : '') +
    (id.note ? '<div class="ln" style="margin-top:6px;border-top:1px dashed rgba(255,255,255,.3);padding-top:6px">' + esc(id.note) + '</div>' : '') + '</div>' +
    '<div class="rowgap" style="margin-top:12px"><button class="btn" data-act="memEdit">✏️ 编辑信息</button><button class="btn ghost" data-act="pcPrintMem">🖨️ 打印随身卡</button></div>');
  html += '<div class="sec-title">重要物品与事项登记<span class="more"><span class="card-a link" data-act="memItemNew">＋ 添加</span></span></div>';
  html += card('', items.length ? items.map(x =>
    '<div class="item" data-act="memItemDetail" data-id="' + x.id + '"><span class="ic">🔐</span><div class="bd"><div class="tt">' + esc(x.title) + '</div><div class="sub">📍 ' + esc(x.place || '未记录位置') + (x.note ? ' · ' + esc(x.note) : '') + '</div></div><span class="rt">›</span></div>').join('')
    : emptyBox('🔐', '登记存折、证件、保险单等的位置，家人都能查到', '<button class="btn mini" data-act="memItemNew">＋ 添加</button>'));
  return html;
}
Actions.memEdit = () => {
  const id = (S.memory && S.memory.identity) || {};
  openForm({
    title: '应急身份卡信息',
    fields: [
      { key: 'name', label: '姓名', type: 'text', value: id.name || '' },
      { key: 'birth', label: '出生日期', type: 'text', value: id.birth || '', placeholder: '可自由输入：1964-02-18 / 1964年2月18日' },
      { key: 'blood', label: '血型', type: 'text', value: id.blood || '' },
      { key: 'address', label: '家庭住址', type: 'text', value: id.address || '' },
      { key: 'diagnosis', label: '病情简述', type: 'text', value: id.diagnosis || '', placeholder: '如：脑瘤，正在化疗，说话可能不清' },
      { key: 'allergy', label: '过敏信息', type: 'text', value: id.allergy || '' },
      { type: 'head', label: '紧急联系人' },
      { key: 'contactName', label: '联系人1', type: 'text', value: id.contactName || '' },
      { key: 'contactPhone', label: '电话1', type: 'text', value: id.contactPhone || '' },
      { key: 'contactName2', label: '联系人2', type: 'text', value: id.contactName2 || '' },
      { key: 'contactPhone2', label: '电话2', type: 'text', value: id.contactPhone2 || '' },
      { key: 'note', label: '给帮助者的留言', type: 'textarea', value: id.note || '', rows: 2, placeholder: '如：请帮我联系我女儿，谢谢您' }
    ],
    onSubmit: d => { d.birth = normDate(d.birth); S.memory = S.memory || { items: [] }; S.memory.identity = d; }
  });
};
Actions.pcPrintMem = () => {
  const id = (S.memory && S.memory.identity) || {};
  const items = (S.memory && S.memory.items) || [];
  doPrint('<div class="prt-title">应急随身卡</div>' +
    [['姓名', id.name], ['出生', id.birth], ['血型', id.blood], ['住址', id.address], ['病情', id.diagnosis], ['过敏', id.allergy],
    ['紧急联系人', (id.contactName || '') + ' ' + (id.contactPhone || '')], ['备用联系人', (id.contactName2 || '') + ' ' + (id.contactPhone2 || '')]]
      .filter(x => x[1]).map(x => '<div class="prt-row"><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></div>').join('') +
    (id.note ? '<p class="prt-tip">' + esc(id.note) + '</p>' : '') +
    (items.length ? '<div class="prt-title" style="font-size:17px;margin-top:14px">家中重要物品位置（家属用）</div>' + items.map(x => '<div class="prt-row"><span>' + esc(x.title) + '</span><b>' + esc(x.place || '') + '</b></div>').join('') : '') +
    '<p class="prt-tip">如果您捡到这张卡，请帮助联系上面的家人，万分感谢！ · 胶友互助 微光同行病友群工具</p>');
};
Actions.memItemNew = () => openMemItemForm(null);
Actions.memItemDetail = el => {
  const x = byId((S.memory && S.memory.items) || [], el.dataset.id);
  if (!x) return;
  let body = '<table class="tb"><tr><th style="width:30%">位置</th><td>' + esc(x.place || '未记录') + '</td></tr>' +
    (x.note ? '<tr><th>备注</th><td>' + esc(x.note) + '</td></tr>' : '') + '</table>';
  if ((x.images || []).length) body += '<div style="margin-top:10px">' + imgStrip(x.images) + '</div>';
  body += '<div class="rowgap" style="margin-top:12px"><button class="btn ghost" data-act="memItemEdit" data-id="' + x.id + '">编辑</button><button class="btn plain" data-act="memItemDel" data-id="' + x.id + '">删除</button></div>';
  openSheet('<div class="sheet-head"><b>' + esc(x.title) + '</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' + body + '</div>');
};
Actions.memItemEdit = el => { closeModal(); setTimeout(() => openMemItemForm(byId(S.memory.items, el.dataset.id)), 200); };
Actions.memItemDel = el => {
  closeModal();
  confirmSheet('确定删除该条登记吗？', () => { delById(S.memory.items, el.dataset.id); save(); render(); toast('已删除'); });
};
function openMemItemForm(x) {
  const isEdit = !!x;
  x = x || {};
  openForm({
    title: isEdit ? '编辑登记' : '登记重要物品/事项',
    fields: [
      { key: 'title', label: '名称', type: 'text', value: x.title, required: true, placeholder: '如：存折和银行卡 / 房产证 / 保险单' },
      { key: 'place', label: '存放位置', type: 'text', value: x.place || '', placeholder: '如：卧室五斗柜第二层铁盒' },
      { key: 'note', label: '备注（密码提示等，谨慎填写）', type: 'textarea', value: x.note || '', rows: 2 },
      { key: 'images', label: '照片', type: 'images', value: x.images || [] }
    ],
    onSubmit: d => {
      const obj = { id: isEdit ? x.id : uid(), title: d.title.trim(), place: d.place.trim(), note: d.note, images: d.images };
      if (isEdit) { const i = S.memory.items.findIndex(y => y.id === x.id); if (i > -1) S.memory.items[i] = obj; }
      else S.memory.items.push(obj);
    }
  });
}
