'use strict';
/* ============ 指南查询中心（V2.1 4段交互导航：治疗路线 / 20症状速查 / 禁忌+康复+鉴别 / 专题库） ============ */
Routes.knowledge = { title: '指南', tab: 'knowledge', render: renderKnowledge, after: afterKnowledge };
const KBQ = { tab: 'pathway', q: '', symQ: '', symCat: '', tabooQ: '', tabooLvl: '', tabooCat: '', tabooAll: false, open: {} };

function stripHtml(html) { return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); }

function renderSymGuideList() {
  const q = (KBQ.symQ || '').trim().toLowerCase();
  const cat = KBQ.symCat || '';
  const items = SYMPTOM_PRESETS.filter(p => p.id !== 'other').map(p => ({ p, g: SYMPTOM_GUIDES[p.id] })).filter(x => x.g);
  const filtered = items.filter(({ p, g }) => {
    if (cat && g.cat !== cat) return false;
    if (!q) return true;
    return (p.name + g.name + g.cat + g.redFlags + g.homeCare + g.donts + g.principles + g.tellDoctor).toLowerCase().includes(q);
  });
  if (!filtered.length) return card('', emptyBox('🩺', '没有匹配的症状处置指南'));
  return filtered.map(({ p, g }) =>
    '<div class="triage-card">' +
    '<div class="spread"><h4>' + p.icon + ' ' + esc(g.name) + ' <span class="chip blue">' + esc(g.cat) + '</span></h4>' +
    '<button class="btn mini ghost" data-act="symPreset" data-id="' + p.id + '">⚡ 去记录</button></div>' +
    '<div class="alert danger" style="margin:4px 0 6px"><span class="em">🚨</span><div><b>立即就医红线：</b>' + esc(g.redFlags) + '</div></div>' +
    '<div class="triage-row">🏠 <b>居家护理：</b>' + esc(g.homeCare) + '</div>' +
    '<div class="triage-row" style="color:var(--warn)">⛔ <b>不要这样做：</b>' + esc(g.donts) + '</div>' +
    '<div class="triage-row">💊 <b>对症原则（遵医嘱）：</b>' + esc(g.principles) + '</div>' +
    '<div class="triage-row muted">💬 <b>复诊告诉医生：</b>' + esc(g.tellDoctor) + '</div>' +
    '</div>'
  ).join('');
}

function renderTabooCardHtml(x, reasonText) {
  const badge = x.level === 'red' ? '<span class="chip red">🚫 红灯禁忌</span>'
    : x.level === 'amber' ? '<span class="chip amber">⚠️ 黄灯慎用/核对</span>'
    : '<span class="chip green">✅ 绿灯安全推荐</span>';
  return '<div class="taboo-item ' + x.level + '">' +
    '<div class="spread"><b>' + esc(x.name) + '</b><span>' + badge + ' <span class="tiny muted">' + esc(x.cat) + '</span></span></div>' +
    (reasonText ? '<div class="tiny" style="margin-top:3px;color:var(--danger);font-weight:600">📌 关联原因：' + esc(reasonText) + '</div>' : '') +
    '<div class="small" style="margin-top:4px;font-weight:600">' + esc(x.summary) + '</div>' +
    '<div class="tiny muted" style="margin-top:3px;line-height:1.55">🔍 <b>原因：</b>' + esc(x.why) + '</div>' +
    '<div class="tiny" style="margin-top:3px;line-height:1.55;color:#115e59">💡 <b>替代/做法：</b>' + esc(x.alt) + '</div>' +
    '</div>';
}

function renderTabooListHtml() {
  const db = typeof TABOO_QUERY_DB !== 'undefined' ? TABOO_QUERY_DB : [];
  const q = (KBQ.tabooQ || '').trim().toLowerCase();
  let list = db.filter(x => {
    if (KBQ.tabooLvl && x.level !== KBQ.tabooLvl) return false;
    if (KBQ.tabooCat && x.cat !== KBQ.tabooCat) return false;
    if (!q) return true;
    return (x.name + ' ' + x.aliases + ' ' + x.cat + ' ' + x.summary + ' ' + x.why + ' ' + x.alt).toLowerCase().includes(q);
  });
  if (!list.length) return card('', emptyBox('🔍', '未在 36 条饮食药物禁忌库中找到匹配词条（可换简称试试，如 柚子/鱼油/退烧药）'));
  const hasFilter = !!(q || KBQ.tabooLvl || KBQ.tabooCat || KBQ.tabooAll);
  const shown = hasFilter ? list : list.slice(0, 8);
  return shown.map(x => renderTabooCardHtml(x, '')).join('') +
    (!hasFilter && list.length > 8
      ? '<div style="text-align:center;margin:4px 0 12px"><button class="btn ghost mini" data-act="kbTabooShowAll">展开全部 ' + list.length + ' 条词库 ▾</button></div>'
      : hasFilter && !q && !KBQ.tabooLvl && !KBQ.tabooCat && list.length > 8
        ? '<div style="text-align:center;margin:4px 0 12px"><button class="btn plain mini" data-act="kbTabooShowAll">收起词库 ▴</button></div>' : '');
}

function renderCarePacksHtml() {
  const curStage = typeof guessCurrentStageId === 'function' ? guessCurrentStageId() : 'dx';
  const pf = (S.patient && S.patient.profile) || {};
  const areas = Array.isArray(pf.functionalArea) ? pf.functionalArea : [];
  const tr = S.treatments || {};
  const inRtOrTtf = !!(tr.rt && tr.rt.enabled) || !!(tr.ttf && tr.ttf.enabled);
  const neutRec = typeof _findLatestLabAny === 'function' ? _findLatestLabAny(S.labs, ['NEUT'], todayStr(), 30) : null;
  const pltRec = typeof _findLatestLabAny === 'function' ? _findLatestLabAny(S.labs, ['PLT'], todayStr(), 30) : null;
  const lowBlood = (neutRec && neutRec.items.NEUT < 1.5) || (pltRec && pltRec.items.PLT < 100);
  const checks = S.careChecks || {};

  const scored = CARE_PACKS.map((pk, idx) => {
    let rec = false;
    if (pk.stages && pk.stages.includes(curStage)) rec = true;
    if (pk.areaMatch && pk.areaMatch.some(a => areas.includes(a))) rec = true;
    if (pk.needRtOrTtf && inRtOrTtf) rec = true;
    if (pk.needLowBlood && lowBlood) rec = true;
    return { pk, rec, idx };
  }).sort((a, b) => (b.rec ? 1 : 0) - (a.rec ? 1 : 0) || a.idx - b.idx);

  return scored.map(({ pk, rec }) => {
    const done = pk.items.filter(it => !!checks[it.id]).length;
    const pct = pk.items.length ? Math.round(done / pk.items.length * 100) : 0;
    return card(pk.icon + ' ' + esc(pk.title) + (rec ? ' <span class="chip amber">✨ 现阶段推荐</span>' : ''),
      '<div class="spread tiny muted"><span>' + esc(pk.badge) + '</span><b>已落实 ' + done + '/' + pk.items.length + '（' + pct + '%）</b></div>' +
      '<div class="prog-bar"><div class="prog-fill" style="width:' + pct + '%"></div></div>' +
      pk.items.map(it => {
        const ok = !!checks[it.id];
        const inSched = it.sched && (S.schedule || []).some(s => s && s.title === it.sched.title);
        return '<div class="care-item' + (ok ? ' done' : '') + '">' +
          '<button type="button" class="ckb" data-act="careToggle" data-id="' + it.id + '">' + (ok ? '✓' : '') + '</button>' +
          '<div class="bd" style="flex:1"><div class="small ctxt" style="line-height:1.65;cursor:pointer" data-act="careToggle" data-id="' + it.id + '">' + esc(it.text) + '</div>' +
          (it.sched ? '<div style="margin-top:4px">' +
            (inSched ? '<span class="chip green">✓ 已在今日日程</span>'
              : '<button class="chip" data-act="careAddSched" data-id="' + it.id + '">＋ 加入今日日程（' + esc(it.sched.time) + '）</button>') +
            '</div>' : '') +
          '</div></div>';
      }).join(''));
  }).join('');
}

function renderKbArticlesHtml() {
  const q = (KBQ.q || '').trim().toLowerCase();
  const builtIn = KB_ARTICLES.filter(a => !q || (a.title + stripHtml(a.body)).toLowerCase().includes(q));
  const custom = (S.knowledge.custom || []).filter(a => !q || (a.title + a.body).toLowerCase().includes(q));
  if (!builtIn.length && !custom.length) return card('', emptyBox('📚', '没有匹配的文章'));
  return card('', builtIn.map(a =>
    '<div class="kb-item' + (KBQ.open[a.id] ? ' open' : '') + '"><div class="kb-head" data-act="kbToggle" data-id="' + a.id + '"><span>' + a.emoji + '</span><span class="tt">' + esc(a.title) + (a.tag ? ' <span class="tiny muted">[' + esc(a.tag) + ']</span>' : '') + '</span><span class="ar">›</span></div><div class="kb-body">' + a.body + '</div></div>').join('') +
    (custom.length ? '<div class="fhead" style="margin-left:0">📥 我导入的资料</div>' + custom.map(a =>
      '<div class="kb-item' + (KBQ.open[a.id] ? ' open' : '') + '"><div class="kb-head" data-act="kbToggle" data-id="' + a.id + '"><span>📄</span><span class="tt">' + esc(a.title) + '</span><span class="ar">›</span></div>' +
      '<div class="kb-body">' + esc(a.body).replace(/\n/g, '<br>') +
      '<div class="rowgap" style="margin-top:8px"><button class="btn ghost mini" data-act="kbEdit" data-id="' + a.id + '">编辑</button><button class="btn plain mini" data-act="kbDel" data-id="' + a.id + '">删除</button></div></div></div>').join('') : ''));
}

function renderKnowledge() {
  const segs = [
    ['pathway', '🗺️', '治疗路线'],
    ['symptoms', '🩺', '症状速查'],
    ['care', '🌿', '护理禁忌'],
    ['articles', '📚', '专题库']
  ];
  let html = '<div class="seg">' + segs.map(s =>
    '<button type="button" class="seg-btn' + (KBQ.tab === s[0] ? ' on' : '') + '" data-act="kbTab" data-tab="' + s[0] + '"><span class="seg-ic">' + s[1] + '</span><span>' + s[2] + '</span></button>').join('') + '</div>';

  if (KBQ.tab === 'pathway') {
    html += renderPathwaySection(true);
  } else if (KBQ.tab === 'symptoms') {
    const cats = [...new Set(Object.values(SYMPTOM_GUIDES).filter(g => g.cat !== '综合记录').map(g => g.cat))];
    html += card('🩺 20类常见并发症状处置速查',
      '<p class="small muted" style="margin:0 0 8px">遇到突发或常见并发症状，先看红色急诊线、居家可做的事与不能踩的坑；也可直接点「去记录」。</p>' +
      '<input type="text" class="inp" id="symGuideSearch" placeholder="🔍 搜症状或关键词：如 癫痫 / 发热 / 血栓 / 喷射 / 呛咳" value="' + esc(KBQ.symQ) + '">' +
      '<div style="margin-top:8px">' + chipBar('<span class="chip' + (KBQ.symCat === '' ? ' on' : '') + '" data-act="kbSymCat" data-cat="">全部</span>' +
        cats.map(c => '<span class="chip' + (KBQ.symCat === c ? ' on' : '') + '" data-act="kbSymCat" data-cat="' + esc(c) + '">' + esc(c) + '</span>').join(''),
        { key: 'kb.symcat', collapse: true }) + '</div>' +
      '<div style="margin-top:8px"><button class="btn mini danger" data-act="emgOpen">🚨 6类突发急救红线速查</button></div>');
    html += '<div id="symGuideList">' + renderSymGuideList() + '</div>';
    html += '<p class="tiny muted" style="text-align:center">' + esc(DISCLAIMER) + '</p>';
  } else if (KBQ.tab === 'care') {
    const db = typeof TABOO_QUERY_DB !== 'undefined' ? TABOO_QUERY_DB : [];
    const personal = typeof matchPersonalTaboos === 'function' ? matchPersonalTaboos(S, db) : [];
    const cats = [...new Set(db.map(x => x.cat))];

    /* 快捷直达锚点 */
    html += '<div class="anchor-bar">' +
      '<button type="button" class="chip on" data-act="kbJumpSec" data-target="#sec-taboo">🔍 饮食药物禁忌(' + db.length + ')</button>' +
      '<button type="button" class="chip" data-act="kbJumpSec" data-target="#sec-carepacks">🌿 6大康复护理包</button>' +
      '<button type="button" class="chip" data-act="kbJumpSec" data-target="#sec-mridiff">🩻 假性进展鉴别卡</button></div>';

    /* 1) 个体化关联提醒 + 36 词交互式禁忌查询引擎 */
    html += '<div id="sec-taboo" class="sec-anchor"></div>';
    if (personal.length) {
      html += card('📌 与当前在用药 / 血象直接相关的注意（' + personal.length + '条）',
        '<p class="tiny muted" style="margin:0 0 8px">系统已自动扫描在用药、近 30 天血常规与分型档案，置顶最应规避的饮食与药物冲突：</p>' +
        personal.slice(0, 6).map(h => renderTabooCardHtml(h.item, h.reasons.join(' · '))).join(''));
    }
    html += card('🔍 饮食 · 药物 · 补剂禁忌速查（' + db.length + '条常见疑问）',
      '<input type="text" class="inp" id="tabooSearch" placeholder="🔍 搜任何想吃/想问的：如 柚子 / 海鲜 / 布洛芬 / 鱼油 / 咖啡 / 安素" value="' + esc(KBQ.tabooQ) + '">' +
      '<div style="margin-top:8px">' + chipBar(
        [['', '全部级别'], ['red', '🚫 红灯禁忌'], ['amber', '⚠️ 黄灯慎用'], ['green', '✅ 绿灯安全']].map(x =>
          '<span class="chip' + (KBQ.tabooLvl === x[0] ? ' on' : '') + '" data-act="kbTabooLvl" data-v="' + x[0] + '">' + x[1] + '</span>').join('') +
        cats.map(c => '<span class="chip' + (KBQ.tabooCat === c ? ' on' : '') + '" data-act="kbTabooCat" data-v="' + esc(c) + '">' + esc(c) + '</span>').join(''),
        { key: 'kb.taboo', collapse: true }) + '</div>');
    html += '<div id="tabooList">' + renderTabooListHtml() + '</div>';

    /* 折叠式地中海饮食与特医食品表 */
    html += card('',
      '<details class="fgroup" style="margin:0"><summary class="fhead">🥗 地中海抗炎饮食 6 项清单 & 特医食品选型表</summary>' +
      '<div class="fwrap" style="padding:8px 4px">' +
      '<ul class="small" style="margin:0 0 10px;padding-left:18px;line-height:1.75">' +
      DIET_DRUG_TABOOS.mediterraneanChecklist.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      '<div class="tb-wrap"><table class="tb"><tr><th>适用情形</th><th>常见特医食品方向（遵医生/营养科）</th></tr>' +
      DIET_DRUG_TABOOS.medicalFoods.map(f => '<tr><td class="wrap">' + esc(f.cond) + '</td><td class="wrap">' + esc(f.opt) + '</td></tr>').join('') +
      '</table></div></div></details>');

    /* 2) 6 大可打卡康复护理包 */
    html += '<div id="sec-carepacks" class="sec-anchor"></div><div class="sec-title">🌿 6大场景康复与居家护理包（可打勾 · 一键进日程）</div>';
    html += renderCarePacksHtml();

    /* 3) 假性进展 / 坏死交互鉴别卡 & 6 类 MRI 对比表 */
    html += '<div id="sec-mridiff" class="sec-anchor"></div>';
    html += renderMriDiffSection(true);
  } else {
    html += card('📚 专病科普与自定义知识库',
      '<p class="small muted" style="margin:0 0 8px">收录指南核心问答、术语词典，并支持把 WPS 知识库「胶质瘤治疗」原文粘贴导入到本机。</p>' +
      '<input type="text" class="inp" id="kbSearch" placeholder="🔍 搜索关键词，如：癫痫 / 血象 / 假性进展 / 门特" value="' + esc(KBQ.q) + '">' +
      '<div class="rowgap" style="margin-top:10px"><button class="btn ghost" data-act="kbImport">📥 粘贴导入（如WPS知识库内容）</button></div>');
    html += '<div id="kbList">' + renderKbArticlesHtml() + '</div>';
    html += '<p class="tiny muted" style="text-align:center">' + esc(DISCLAIMER) + '</p>';
  }
  return html;
}

function bindLiveSearch(id, onVal) {
  const inp = $(id);
  if (!inp || inp.dataset.bound) return;
  inp.dataset.bound = '1';
  let comp = false;
  inp.addEventListener('compositionstart', () => { comp = true; });
  inp.addEventListener('compositionend', () => { comp = false; onVal(inp.value); });
  inp.addEventListener('input', () => { if (!comp) onVal(inp.value); });
}

function afterKnowledge() {
  bindLiveSearch('#kbSearch', val => {
    KBQ.q = val;
    const box = $('#kbList');
    if (box) box.innerHTML = renderKbArticlesHtml();
  });
  bindLiveSearch('#symGuideSearch', val => {
    KBQ.symQ = val;
    const box = $('#symGuideList');
    if (box) box.innerHTML = renderSymGuideList();
  });
  bindLiveSearch('#tabooSearch', val => {
    KBQ.tabooQ = val;
    const box = $('#tabooList');
    if (box) box.innerHTML = renderTabooListHtml();
  });
  bindMriSearch();
}

Actions.kbTab = el => { KBQ.tab = el.dataset.tab || 'pathway'; render({ keepScroll: false }); };
Actions.kbSymCat = el => { KBQ.symCat = el.dataset.cat || ''; render({ keepScroll: true }); };
Actions.kbJumpSec = el => {
  const bar = el.closest('.anchor-bar');
  if (bar) $$('.chip', bar).forEach(c => c.classList.toggle('on', c === el));
  const t = $(el.dataset.target);
  if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
Actions.kbTabooLvl = el => { KBQ.tabooLvl = el.dataset.v || ''; render({ keepScroll: true }); };
Actions.kbTabooCat = el => { KBQ.tabooCat = KBQ.tabooCat === el.dataset.v ? '' : (el.dataset.v || ''); render({ keepScroll: true }); };
Actions.kbTabooShowAll = () => { KBQ.tabooAll = !KBQ.tabooAll; render({ keepScroll: true }); };
Actions.careToggle = el => {
  const id = el.dataset.id;
  if (!id) return;
  S.careChecks = S.careChecks || {};
  if (S.careChecks[id]) delete S.careChecks[id];
  else S.careChecks[id] = true;
  save(); render({ keepScroll: true });
};
Actions.careAddSched = el => {
  const id = el.dataset.id;
  const item = CARE_PACKS.flatMap(p => p.items).find(it => it.id === id);
  if (!item || !item.sched) return;
  S.schedule = S.schedule || [];
  if (S.schedule.some(s => s && s.title === item.sched.title)) { toast('今日日程中已有该项目'); return; }
  S.schedule.push({ id: uid(), icon: item.sched.icon || '📌', time: item.sched.time || '10:00', title: item.sched.title, on: true });
  save(); render({ keepScroll: true });
  toast('已加入「今日日程」与患者端提示卡 ✓');
};
Actions.kbToggle = el => {
  const item = el.closest('.kb-item');
  if (!item) return;
  item.classList.toggle('open');
  KBQ.open[el.dataset.id] = item.classList.contains('open');
};
Actions.kbImport = () => {
  openForm({
    title: '📥 粘贴导入文章',
    fields: [
      { key: 'title', label: '文章标题', type: 'text', required: true, placeholder: '如：WPS知识库-胶质瘤治疗经验' },
      { key: 'body', label: '正文（从WPS知识库复制粘贴即可）', type: 'textarea', rows: 10, required: true }
    ],
    onSubmit: d => {
      S.knowledge.custom = S.knowledge.custom || [];
      S.knowledge.custom.unshift({ id: uid(), title: d.title.trim(), body: d.body, createdAt: Date.now() });
      toast('已导入知识库');
    }
  });
};
Actions.kbEdit = el => {
  const a = byId(S.knowledge.custom || [], el.dataset.id);
  if (!a) return;
  openForm({
    title: '编辑文章',
    fields: [
      { key: 'title', label: '标题', type: 'text', value: a.title, required: true },
      { key: 'body', label: '正文', type: 'textarea', rows: 10, value: a.body, required: true }
    ],
    onSubmit: d => { a.title = d.title.trim(); a.body = d.body; }
  });
};
Actions.kbDel = el => {
  confirmSheet('确定删除该文章吗？', () => { delById(S.knowledge.custom || [], el.dataset.id); save(); render({ keepScroll: true }); toast('已删除'); });
};
