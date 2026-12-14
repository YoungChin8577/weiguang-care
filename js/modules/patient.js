'use strict';
/* ============ 患者端：提示卡 / 单状态机呼吸安抚 / 记忆守护(安全分拆打印) / 日程编辑 ============ */
Routes.patient = { title: '患者端', tab: 'patient', render: renderPatient };
Routes.memory = { title: '记忆守护', tab: 'patient', back: true, render: renderMemory };

let pcTimer = null, pcSoothTimer = null, soothTimer = null, soothClkTimer = null;
let _soothRunId = 0, _soothPhase = '';

function clearSoothTimers() {
  clearTimeout(soothTimer);
  clearInterval(pcSoothTimer);
  clearInterval(soothClkTimer);
  soothTimer = null;
  pcSoothTimer = null;
  soothClkTimer = null;
  _soothPhase = '';
}

function effectiveIdentity() {
  const p = S.patient || {};
  const id = (S.memory && S.memory.identity) || {};
  return {
    name: id.name || p.name || '',
    birth: id.birth || p.birth || '',
    blood: id.blood || '',
    address: id.address || '',
    diagnosis: id.diagnosis || p.diagnosis || '',
    allergy: id.allergy || p.allergy || '',
    contactName: id.contactName || '',
    contactPhone: id.contactPhone || p.phone || '',
    contactName2: id.contactName2 || '',
    contactPhone2: id.contactPhone2 || '',
    note: id.note || ''
  };
}

function renderPatient() {
  const p = S.patient || {};
  const ap = activePhase();
  const id = effectiveIdentity();
  let html = '';

  /* 患者信息卡（可点击直接编辑档案） */
  html += '<div class="idcard" data-act="profileEdit" style="cursor:pointer">' +
    '<div class="spread"><div><div class="nm">' + (id.name ? esc(id.name) : '点击完善患者档案') +
    (id.birth ? ' <span style="font-size:.82rem;font-weight:400;opacity:.88">' + esc(id.birth) + '</span>' : '') + '</div></div>' +
    '<span style="font-size:.76rem;opacity:.88">编辑档案 ›</span></div>' +
    (id.diagnosis ? '<div class="ln"><b>诊断</b>' + esc(id.diagnosis) + '</div>' : '') +
    (ap ? '<div class="ln"><b>阶段</b>' + esc(ap.name) + '</div>' : '') +
    (id.contactName || id.contactPhone ? '<div class="ln"><b>紧急联系</b>' + esc((id.contactName || '家人') + ' ' + (id.contactPhone || '')) + '</div>' : '') +
    '</div>';
  html += '<div style="height:12px"></div>';

  /* 每日提示卡 */
  html += card('🌟 每日提示卡',
    '<p class="small muted" style="margin:0 0 10px">给患者看的大字卡片：吃饭、吃药、睡觉、活动一项项勾选；含下一颗药提醒与紧急联系，可全屏展示或打印贴在床头。</p>' +
    '<div class="rowgap"><button class="btn" data-act="pcOpen" style="flex:1">🌟 打开提示卡</button><button class="btn ghost" data-act="pcPrint">🖨️ 打印</button></div>');

  /* 安抚模式 */
  html += card('🌊 安抚模式',
    '<p class="small muted" style="margin:0 0 10px">患者烦躁、谵妄或睡前焦虑时使用：跟随光圈 4 秒吸气、6 秒呼气，配安心语句帮助平静下来。</p>' +
    '<div class="rowgap"><button class="btn" data-act="soothOpen" style="flex:1">🌊 开始安抚</button></div>');

  /* 记忆守护 */
  html += '<div class="sec-title">记忆守护（应对失忆/走失）</div>';
  const rawId = (S.memory && S.memory.identity) || {};
  html += card('',
    '<div class="setrow" data-act="goto" data-view="memory"><span class="ic">🧠</span><div class="bd"><div class="tt">应急身份卡 + 重要物品登记</div><div class="sub">' +
    (rawId.name || id.name ? '已关联：' + esc(rawId.name || id.name) + (id.contactName ? ' · 联系人 ' + esc(id.contactName) : ' · 建议补全紧急联系人') : '记录身份信息、联系人与家中重要物品位置') + '</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="pcPrintMem"><span class="ic">🖨️</span><div class="bd"><div class="tt">打印随身应急卡（不含家中贵重物品）</div><div class="sub">仅印姓名、病情、过敏与家人电话，放在口袋/挂脖防走失</div></div><span class="ar">›</span></div>');

  /* 今日日程编辑 */
  const sched = [...(S.schedule || [])].sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  html += '<div class="sec-title">今日日程（提示卡内容）<span class="more"><span class="card-a link" data-act="schedNew">＋ 添加</span></span></div>';
  html += card('', sched.length ? sched.map(x =>
    '<div class="item"><span class="ic">' + (x.icon || '📌') + '</span><div class="bd"><div class="tt" style="' + (x.on === false ? 'opacity:.45' : '') + '">' + esc(x.title) + '</div><div class="sub">' + esc(x.time) + (x.on === false ? ' · 已停用' : '') + '</div></div>' +
    '<span class="rt"><span class="rowgap">' +
    '<button class="chip" data-act="schedEdit" data-id="' + x.id + '">改</button>' +
    '<button class="chip" data-act="schedToggle" data-id="' + x.id + '">' + (x.on === false ? '启用' : '停用') + '</button>' +
    '<button class="chip red" data-act="schedDel" data-id="' + x.id + '">删</button>' +
    '</span></span></div>').join('')
    : emptyBox('🗓', '添加吃饭、吃药、睡觉、活动等日常提醒'));
  return html;
}

Actions.schedNew = () => openSchedForm(null);
Actions.schedEdit = el => openSchedForm(byId(S.schedule, el.dataset.id));
Actions.schedToggle = el => {
  const x = byId(S.schedule, el.dataset.id);
  if (!x) return;
  x.on = x.on === false;
  save(); render({ keepScroll: true });
};
Actions.schedDel = el => {
  const x = byId(S.schedule, el.dataset.id);
  if (!x) return;
  confirmSheet('确定删除日程「' + esc(x.title) + '」？', () => {
    delById(S.schedule, el.dataset.id);
    save(); render({ keepScroll: true }); toast('已删除');
  });
};
function openSchedForm(x) {
  const isEdit = !!x;
  x = x || {};
  openForm({
    title: isEdit ? '编辑日程' : '添加日程',
    fields: [
      { key: 'icon', label: '图标（一个emoji）', type: 'text', value: x.icon || '📌', placeholder: '🍚 / 💊 / 🛏️ / 🚶' },
      { key: 'time', label: '时间', type: 'time', value: x.time || '08:00', required: true },
      { key: 'title', label: '事项', type: 'text', value: x.title || '', required: true, placeholder: '如：吃早餐 / 早晨的药 / 散步' }
    ],
    onSubmit: d => {
      if (isEdit) {
        x.icon = d.icon || '📌'; x.time = d.time; x.title = d.title.trim();
      } else {
        S.schedule.push({ id: uid(), icon: d.icon || '📌', time: d.time, title: d.title.trim(), on: true });
      }
    }
  });
}

/* ---------- 每日提示卡（全屏） ---------- */
Actions.pcOpen = () => {
  clearInterval(pcTimer);
  clearSoothTimers();
  const root = $('#overlay-root');
  root.innerHTML = '<div id="pcard" class="ov on"><button class="pc-close" data-act="pcClose" type="button" aria-label="关闭">✕</button><div id="pcInner"></div></div>';
  pcRender();
  pcTimer = setInterval(() => { if ($('#pcard')) pcRender(); else { clearInterval(pcTimer); pcTimer = null; } }, 30000);
  const msgs = S.soothing && S.soothing.length ? S.soothing : DEFAULT_SOOTHING;
  let mi = Math.floor(Math.random() * msgs.length);
  const el = () => $('#pcSooth');
  if (el()) el().textContent = msgs[mi];
  pcSoothTimer = setInterval(() => {
    if (!$('#pcard')) { clearInterval(pcSoothTimer); pcSoothTimer = null; return; }
    mi = (mi + 1) % msgs.length;
    const e = el();
    if (e) {
      e.style.opacity = 0;
      setTimeout(() => { const cur = el(); if (cur && $('#pcard')) { cur.textContent = msgs[mi]; cur.style.opacity = 1; } }, 450);
    }
  }, 9000);
};
Actions.pcClose = () => {
  $('#overlay-root').innerHTML = '';
  clearInterval(pcTimer); pcTimer = null;
  clearSoothTimers();
};
function pcNextMed() {
  const now = nowTime();
  const plan = todayMedPlan();
  const next = plan.find(x => !x.status && x.time >= now) || plan.find(x => !x.status);
  if (!next) return plan.length ? '💊 今天的药都吃完啦，真棒！' : '';
  return '💊 ' + next.time + ' 该吃 ' + next.m.name + (next.m.dose ? '（' + next.m.dose + '）' : '');
}
function pcRender() {
  const el = $('#pcInner');
  if (!el) return;
  const t = todayStr();
  const ap = activePhase();
  const id = effectiveIdentity();
  const ck = S.checkins[t] || {};
  const sched = (S.schedule || []).filter(x => x.on !== false).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  let html = '<div class="pc-clock" id="pcClock">' + nowTime() + '</div>' +
    '<div class="pc-date">' + fmtDate(t) + ' ' + weekday(t) + '</div>' +
    (ap ? '<div class="pc-phase"><span>' + esc(ap.name) + (ap.start ? ' · 第' + (daysBetween(ap.start, t) + 1) + '天' : '') + '</span></div>' : '');
  const nx = pcNextMed();
  if (nx) html += '<div class="pc-sec"><h3>接下来</h3><div class="pc-row"><span class="n">' + esc(nx) + '</span></div></div>';
  html += '<div class="pc-sec"><h3>今天的安排</h3>' + sched.map(x => {
    const done = !!ck[x.id];
    return '<div class="pc-row' + (done ? ' done' : '') + '" data-act="pcCk" data-id="' + x.id + '"><span class="t">' + esc(x.time) + '</span><span class="ic">' + (x.icon || '📌') + '</span><span class="n">' + esc(x.title) + '</span><span class="ck">' + (done ? '✓' : '') + '</span></div>';
  }).join('') + '</div>';
  html += '<button class="pc-safe" data-act="pcSafe" type="button">🤍 我很安全</button>';
  const ems = [];
  if (id.contactPhone) ems.push({ n: id.contactName || '紧急联系人1', p: id.contactPhone });
  if (id.contactPhone2) ems.push({ n: id.contactName2 || '紧急联系人2', p: id.contactPhone2 });
  html += '<div class="pc-sec"><h3>联系家人</h3>' +
    (ems.length ? '<div class="pc-em">' + ems.map(x => '<a href="tel:' + esc(x.p) + '">📞 ' + esc(x.n) + '</a>').join('') + '</div>'
      : '<div class="pc-date" style="font-size:.86rem">可在「患者端 → 记忆守护」填写家人电话</div>') +
    (id.address ? '<div class="pc-date" style="margin-top:8px;font-size:.84rem">🏠 ' + esc(id.address) + '</div>' : '') +
    (id.allergy ? '<div class="pc-date" style="margin-top:4px;font-size:.84rem">⚠️ 过敏：' + esc(id.allergy) + '</div>' : '') + '</div>';
  html += '<div class="pc-sooth" id="pcSooth"></div>' +
    '<div class="pc-brand">✦ 胶友互助 · 微光同行 · 陪你稳稳走过每一天</div>';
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
  setTimeout(() => { if ($('#pcard')) { el.textContent = '🤍 我很安全'; el.style.boxShadow = '0 0 34px rgba(245,158,11,.5)'; } }, 3500);
};
Actions.pcPrint = () => {
  const t = todayStr();
  const id = effectiveIdentity();
  const sched = (S.schedule || []).filter(x => x.on !== false).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const plan = todayMedPlan();
  const hdr = typeof brandPrintHeader === 'function' ? brandPrintHeader('我的今日提示卡') : '<div class="prt-title">我的今日提示卡</div>';
  doPrint(hdr +
    '<div class="prt-row"><span>日期</span><b>' + esc(t) + ' ' + weekday(t) + '</b></div>' +
    sched.map(x => '<div class="prt-row"><span>' + esc(x.time) + '</span><b>' + esc(x.title) + '</b></div>').join('') +
    (plan.length ? '<div class="prt-title" style="font-size:17px;margin-top:16px">今天要吃的药</div>' + plan.map(x => '<div class="prt-row"><span>' + esc(x.time) + '</span><b>' + esc(x.m.name) + ' ' + esc(x.m.dose || '') + '</b></div>').join('') : '') +
    ((id.contactName || id.contactPhone) ? '<div class="prt-title" style="font-size:17px;margin-top:16px">家人电话</div><div class="prt-row"><span>' + esc(id.contactName || '家人') + '</span><b>' + esc(id.contactPhone || '') + '</b></div>' +
    (id.contactName2 || id.contactPhone2 ? '<div class="prt-row"><span>' + esc(id.contactName2 || '备用联系人') + '</span><b>' + esc(id.contactPhone2 || '') + '</b></div>' : '') : '') +
    '<p class="prt-tip">✦ 胶友互助 · 微光同行（病友群公益工具）· 提示卡仅供参考，用药请遵医嘱</p>', '微光同行-每日提示卡');
};

/* ---------- 安抚模式（单状态机递归 setTimeout：吸气4秒 / 呼气6秒） ---------- */
Actions.soothOpen = () => {
  clearInterval(pcTimer); pcTimer = null;
  clearSoothTimers();
  const runId = ++_soothRunId;

  const root = $('#overlay-root');
  root.innerHTML = '<div id="soothe" class="ov on"><button class="pc-close" data-act="soothClose" type="button" aria-label="关闭">✕</button>' +
    '<div class="ck2" id="soothClock">' + nowTime() + '</div>' +
    '<div class="br" id="soothBr">吸…气</div>' +
    '<div class="ph" id="soothPh"></div>' +
    '<div class="tiny" style="color:#7fa8a2;margin-top:20px">跟着光圈呼吸 · 吸气4秒 · 呼气6秒</div>' +
    '<div class="pc-brand" style="margin-top:28px">✦ 胶友互助 · 微光同行（病友群公益陪伴）</div></div>';

  const br = $('#soothe #soothBr'), ph = $('#soothe #soothPh');
  const msgs = S.soothing && S.soothing.length ? S.soothing : DEFAULT_SOOTHING;
  let mi = Math.floor(Math.random() * msgs.length);
  ph.textContent = msgs[mi];

  const step = isInhale => {
    if (runId !== _soothRunId || !$('#soothe')) return;
    _soothPhase = isInhale ? 'inhale' : 'exhale';
    br.textContent = isInhale ? '吸…气' : '呼…气';
    br.style.transition = isInhale ? 'transform 4s ease-in-out' : 'transform 6s ease-in-out';
    requestAnimationFrame(() => {
      if (runId !== _soothRunId || !$('#soothe')) return;
      br.style.transform = isInhale ? 'scale(1.05)' : 'scale(.62)';
    });
    soothTimer = setTimeout(() => step(!isInhale), isInhale ? 4000 : 6000);
  };
  br.style.transform = 'scale(.62)';
  void br.offsetWidth;
  step(true);

  pcSoothTimer = setInterval(() => {
    if (runId !== _soothRunId || !$('#soothe')) { clearSoothTimers(); return; }
    mi = (mi + 1) % msgs.length;
    ph.style.opacity = 0;
    setTimeout(() => {
      if (runId !== _soothRunId || !$('#soothe')) return;
      ph.textContent = msgs[mi];
      ph.style.opacity = 1;
    }, 550);
  }, 9000);

  soothClkTimer = setInterval(() => {
    const e = $('#soothClock');
    if (e && runId === _soothRunId) e.textContent = nowTime();
    else clearSoothTimers();
  }, 30000);
};
Actions.soothClose = () => {
  _soothRunId++;
  clearSoothTimers();
  $('#overlay-root').innerHTML = '';
};

/* ---------- 记忆守护 ---------- */
function renderMemory() {
  const id = (S.memory && S.memory.identity) || {};
  const fallback = effectiveIdentity();
  const items = (S.memory && S.memory.items) || [];
  let html = card('🧠 应急身份卡（防走失随身）',
    '<p class="small muted" style="margin:0 0 10px">患者可能出现短期失忆或走失：写清“我是谁、联系谁、病情与过敏”。为防隐私泄露，<b>打印随身卡不会包含下方的家中贵重物品信息</b>。</p>' +
    '<div class="idcard"><div class="nm">' + esc(fallback.name || '未填写姓名') + '</div>' +
    (fallback.birth || id.blood ? '<div class="ln"><b>身份</b>' + esc([fallback.birth, id.blood ? '血型 ' + id.blood : ''].filter(Boolean).join(' · ')) + '</div>' : '') +
    (id.address ? '<div class="ln"><b>区域</b>' + esc(id.address) + '</div>' : '') +
    (fallback.diagnosis ? '<div class="ln"><b>病情</b>' + esc(fallback.diagnosis) + '</div>' : '') +
    (fallback.allergy ? '<div class="ln"><b>过敏</b>' + esc(fallback.allergy) + '</div>' : '') +
    (fallback.contactName || fallback.contactPhone ? '<div class="ln"><b>联系</b>' + esc((fallback.contactName || '家人') + ' ' + (fallback.contactPhone || '')) + '</div>' : '') +
    (id.contactName2 || id.contactPhone2 ? '<div class="ln"><b>备用</b>' + esc((id.contactName2 || '') + ' ' + (id.contactPhone2 || '')) + '</div>' : '') +
    (id.note ? '<div class="ln" style="margin-top:6px;border-top:1px dashed rgba(255,255,255,.3);padding-top:6px">' + esc(id.note) + '</div>' : '') + '</div>' +
    '<div class="rowgap" style="margin-top:12px">' +
    '<button class="btn" data-act="memEdit">✏️ 编辑应急卡</button>' +
    '<button class="btn ghost" data-act="memSyncProfile">🔄 从档案同步</button>' +
    '<button class="btn ghost" data-act="pcPrintMem">🖨️ 打印随身卡</button></div>');

  html += '<div class="sec-title">家中重要物品位置登记（仅家属备查）<span class="more"><span class="rowgap">' +
    (items.length ? '<button class="chip" data-act="pcPrintItems">🖨️ 家属留存打印</button>' : '') +
    '<span class="card-a link" data-act="memItemNew">＋ 添加</span></span></span></div>';
  html += card('', items.length ? items.map(x =>
    '<div class="item" data-act="memItemDetail" data-id="' + x.id + '"><span class="ic">🔐</span><div class="bd"><div class="tt">' + esc(x.title) + '</div><div class="sub">📍 ' + esc(x.place || '未记录位置') + (x.note ? ' · ' + esc(x.note) : '') + '</div></div><span class="rt">›</span></div>').join('')
    : emptyBox('🔐', '登记存折、证件、保险单等位置，家人可查找；不会印在随身防走失卡上', '<button class="btn mini" data-act="memItemNew">＋ 添加</button>'));
  return html;
}

Actions.memSyncProfile = () => {
  const p = S.patient || {};
  S.memory = S.memory || { identity: {}, items: [] };
  S.memory.identity = S.memory.identity || {};
  const id = S.memory.identity;
  let updated = 0;
  if (p.name && id.name !== p.name) { id.name = p.name; updated++; }
  if (p.birth && id.birth !== p.birth) { id.birth = p.birth; updated++; }
  if (p.diagnosis && id.diagnosis !== p.diagnosis) { id.diagnosis = p.diagnosis; updated++; }
  if (p.allergy && id.allergy !== p.allergy) { id.allergy = p.allergy; updated++; }
  if (p.phone && !id.contactPhone) { id.contactPhone = p.phone; updated++; }
  if (updated) { save(); render({ keepScroll: true }); toast('已从患者档案同步 ' + updated + ' 项'); }
  else toast('应急卡信息已与患者档案一致');
};

Actions.memEdit = () => {
  const id = effectiveIdentity();
  const raw = (S.memory && S.memory.identity) || {};
  openForm({
    title: '应急身份卡信息',
    fields: [
      { key: 'name', label: '姓名', type: 'text', value: raw.name || id.name || '' },
      { key: 'birth', label: '出生日期', type: 'text', value: raw.birth || id.birth || '', placeholder: '可自由输入：1964-02-18 / 1964年2月18日' },
      { key: 'blood', label: '血型', type: 'text', value: raw.blood || '' },
      { key: 'address', label: '所在区域/住址', type: 'text', value: raw.address || '', hint: '安全提示：随身卡建议只写到小区或街道名，避免具体门牌号与贵重物品同时暴露' },
      { key: 'diagnosis', label: '病情简述', type: 'text', value: raw.diagnosis || id.diagnosis || '', placeholder: '如：脑胶质瘤术后化疗中，表达可能不清' },
      { key: 'allergy', label: '过敏信息', type: 'text', value: raw.allergy || id.allergy || '' },
      { type: 'head', label: '紧急联系人' },
      { key: 'contactName', label: '联系人1', type: 'text', value: raw.contactName || '' },
      { key: 'contactPhone', label: '电话1', type: 'text', value: raw.contactPhone || id.contactPhone || '' },
      { key: 'contactName2', label: '联系人2', type: 'text', value: raw.contactName2 || '' },
      { key: 'contactPhone2', label: '电话2', type: 'text', value: raw.contactPhone2 || '' },
      { key: 'note', label: '给帮助者的留言', type: 'textarea', value: raw.note || '', rows: 2, placeholder: '如：请帮我联系我女儿，谢谢您' }
    ],
    onSubmit: d => { d.birth = normDate(d.birth); S.memory = S.memory || { items: [] }; S.memory.identity = d; }
  });
};

/* 仅打印随身应急卡：严格剥离家庭贵重物品与存放位置 */
Actions.pcPrintMem = () => {
  const id = effectiveIdentity();
  const hdr = typeof brandPrintHeader === 'function' ? brandPrintHeader('应急随身防走失卡') : '<div class="prt-title">应急随身防走失卡</div>';
  doPrint(hdr +
    [['姓名', id.name], ['出生', id.birth], ['血型', id.blood], ['区域/住址', id.address], ['病情', id.diagnosis], ['过敏', id.allergy],
    ['紧急联系人', [id.contactName, id.contactPhone].filter(Boolean).join(' ')],
    ['备用联系人', [id.contactName2, id.contactPhone2].filter(Boolean).join(' ')]]
      .filter(x => x[1] && String(x[1]).trim()).map(x => '<div class="prt-row"><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></div>').join('') +
    (id.note ? '<p class="prt-tip">' + esc(id.note) + '</p>' : '') +
    '<p class="prt-tip">如果您遇到我迷路或不适，请帮助联系上方家人，万分感谢！ · ✦ 胶友互助 · 微光同行（病友群公益工具）</p>', '微光同行-随身防走失卡');
};

/* 单独打印重要物品位置清单：仅供家属在家归档保管 */
Actions.pcPrintItems = () => {
  const id = effectiveIdentity();
  const items = (S.memory && S.memory.items) || [];
  if (!items.length) { toast('暂无可打印的重要物品记录', 'warn'); return; }
  const hdr = typeof brandPrintHeader === 'function' ? brandPrintHeader('家庭重要物品位置清单（家属留存版）') : '<div class="prt-title">家庭重要物品位置清单（家属留存版）</div>';
  doPrint(hdr +
    '<p class="prt-tip" style="color:#b91c1c;font-weight:700">⚠️ 本清单包含家庭证件与财物存放位置，仅供家属在家妥善保管，切勿放入患者随身口袋！</p>' +
    (id.name ? '<div class="prt-row"><span>患者/户主</span><b>' + esc(id.name) + '</b></div>' : '') +
    '<div class="prt-row"><span>整理日期</span><b>' + esc(todayStr()) + '</b></div>' +
    items.map(x => '<div class="prt-row"><span>' + esc(x.title) + '</span><b>' + esc(x.place || '未填位置') + (x.note ? '（' + esc(x.note) + '）' : '') + '</b></div>').join('') +
    '<p class="prt-tip">✦ 胶友互助 · 微光同行（病友群公益工具）</p>', '微光同行-家庭重要物品清单');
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
  confirmSheet('确定删除该条登记吗？', () => { delById(S.memory.items, el.dataset.id); save(); render({ keepScroll: true }); toast('已删除'); });
};
function openMemItemForm(x) {
  const isEdit = !!x;
  x = x || {};
  openForm({
    title: isEdit ? '编辑重要物品登记' : '登记重要物品/事项',
    fields: [
      { key: 'title', label: '名称', type: 'text', value: x.title || '', required: true, placeholder: '如：存折和银行卡 / 房产证 / 保险单' },
      { key: 'place', label: '存放位置', type: 'text', value: x.place || '', placeholder: '如：卧室五斗柜第二层铁盒' },
      { key: 'note', label: '备注（谨慎填写，勿写明文密码）', type: 'textarea', value: x.note || '', rows: 2 },
      { key: 'images', label: '照片', type: 'images', value: x.images || [] }
    ],
    onSubmit: d => {
      const obj = { id: isEdit ? x.id : uid(), title: d.title.trim(), place: d.place.trim(), note: d.note, images: d.images };
      if (isEdit) { const i = S.memory.items.findIndex(y => y.id === x.id); if (i > -1) S.memory.items[i] = obj; }
      else S.memory.items.push(obj);
    }
  });
}
