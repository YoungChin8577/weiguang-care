'use strict';
/* ============ 我的：结构化患者档案 / 备份状态与媒体保留导入 / 关于 ============ */
Routes.settings = { title: '我的', tab: 'settings', render: renderSettings };

const OMITTED_RE = /^(\[文件已省略\]|__OMITTED_MEDIA__)$/;

function formatProfileSub(p) {
  p = p || {};
  const pf = p.profile || {};
  const subObj = PATHWAY_SUBTYPES.find(x => x.id === pf.subtype);
  const parts = [];
  if (p.gender) parts.push(p.gender);
  if (pf.whoGrade) parts.push('WHO ' + pf.whoGrade + '级');
  if (subObj) parts.push(subObj.short);
  else if (p.diagnosis) parts.push(p.diagnosis.slice(0, 18) + (p.diagnosis.length > 18 ? '…' : ''));
  if (pf.idh) parts.push(pf.idh === 'mutant' ? 'IDH突变' : 'IDH野生');
  if (pf.mgmt) parts.push(pf.mgmt === 'methylated' ? 'MGMT+' : 'MGMT-');
  return parts.join(' · ') || '分级 / IDH / MGMT / 1p19q / 切除程度 / 过敏史';
}

function renderSettings() {
  const p = S.patient || {};
  const lastBk = (S.settings && S.settings.lastBackupAt) || 0;
  const bkDesc = lastBk ? ('上次导出：' + new Date(lastBk).toLocaleString()) : '尚未在本机导出过备份（建议定期导出）';
  let html = '';

  html += '<div class="sec-title">患者档案（专病结构化）</div>';
  html += card('',
    '<div class="setrow" data-act="profileEdit"><span class="ic">👤</span><div class="bd"><div class="tt">' + (p.name ? esc(p.name) : '完善患者专病档案') + '</div>' +
    '<div class="sub">' + esc(formatProfileSub(p)) + '</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="goto" data-view="briefing"><span class="ic">📄</span><div class="bd"><div class="tt">复诊问诊小抄（支持匿名）</div><div class="sub">一键生成带分子分型、用药、近3次血象和影像的一页纸</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="goto" data-view="memory"><span class="ic">🧠</span><div class="bd"><div class="tt">记忆守护</div><div class="sub">应急随身防走失卡、家中重要物品登记</div></div><span class="ar">›</span></div>');

  html += '<div class="sec-title">标签管理</div>';
  html += card('',
    '<div class="setrow" data-act="goto" data-view="tags"><span class="ic">🏷</span><div class="bd"><div class="tt">标签管理</div><div class="sub">' +
    TAG_KINDS.map(k => k.name + ' ' + tagList(k.key).length).join(' · ') + '</div></div><span class="ar">›</span></div>');

  html += '<div class="sec-title">数据管理（仅存本机，请定期备份）</div>';
  html += card('',
    '<div class="tiny muted" style="padding:2px 2px 6px;line-height:1.55">💡 新版覆盖安装不会丢数据；<b>卸载重装或换手机会清空本机数据</b>，换机前请先导出 JSON。</div>' +
    '<div class="setrow" data-act="expJson"><span class="ic">📤</span><div class="bd"><div class="tt">导出全部数据（JSON · 含照片）</div><div class="sub">' + esc(bkDesc) + '</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="expJsonLite"><span class="ic">📤</span><div class="bd"><div class="tt">导出轻量备份（JSON · 不含照片）</div><div class="sub">体积小，适合每周高频存微信收藏；同机恢复可保留原照片</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="impJson"><span class="ic">📥</span><div class="bd"><div class="tt">导入备份（JSON）</div><div class="sub">兼容 V1.x 与 V2.x 备份，覆盖前自动确认并无损迁移</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="snapNew"><span class="ic">🗄️</span><div class="bd"><div class="tt">存档快照</div><div class="sub">在本机创建/恢复/下载重大节点存档点</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="labCsv2"><span class="ic">🩸</span><div class="bd"><div class="tt">导出检查记录 CSV</div><div class="sub">含 UTF-8 BOM，Excel 双击不乱码</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="costCsv2"><span class="ic">💰</span><div class="bd"><div class="tt">导出花费台账 CSV</div><div class="sub">Excel 可打开，含分类与明细合计</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="loadSample"><span class="ic">🧪</span><div class="bd"><div class="tt">载入 ' + esc(APP_VERSION) + ' 示例数据</div><div class="sub">陈建国先生家的完整演示病程（会并入当前数据，体验后可清空）</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="wipeAll"><span class="ic">🗑️</span><div class="bd"><div class="tt" style="color:var(--danger)">清空全部数据</div><div class="sub">不可恢复，请先导出备份</div></div><span class="ar">›</span></div>');

  html += '<div class="sec-title">显示</div>';
  html += card('',
    '<label class="fldswitch" style="margin:0"><span style="font-size:.96rem;font-weight:600">🔍 大字模式（全站放大，含表单与弹窗）</span><input type="checkbox" class="sw" data-act="bigFont" ' + (S.settings.bigFont ? 'checked' : '') + '></label>');

  if (typeof isNativeApp === 'function' && isNativeApp()) {
    html += '<div class="sec-title">手机提醒与原生适配（Android App）</div>';
    html += card('',
      '<label class="fldswitch" style="margin:0 0 8px"><span style="font-size:.96rem;font-weight:600">🔔 每日 / 周期吃药与复查准点通知</span><input type="checkbox" class="sw" data-act="medNotifyToggle" ' + (S.settings.medNotify ? 'checked' : '') + '></label>' +
      '<div class="tiny muted" style="margin-bottom:8px;line-height:1.55">自动按在用药品时刻与重要日期节点滚动排程 35 天通知（5+23 休药期与停用药品不打扰）；为保护隐私，锁屏仅显示药名或节点，绝不出现患者姓名。</div>' +
      '<div class="rowgap"><button class="btn ghost mini" data-act="medNotifySync">🔄 刷新 35 天排程</button>' +
      '<button class="btn plain mini" data-act="medNotifyTest">🔔 测试通知</button>' +
      '<button class="btn plain mini" data-act="medExactAlarm">⏱ 精确闹钟权限</button></div>');
  }

  const brandStar = typeof BRAND_STAR_SVG === 'function' ? BRAND_STAR_SVG(38) : '<span style="font-size:2rem">🌟</span>';
  const brandTagline = typeof BRAND_META !== 'undefined' ? BRAND_META.tagline : '病友家庭共建 · 永久免费 · 零广告 · 数据纯本地';
  html += '<div class="sec-title">关于与病友社群</div>';
  html += card('',
    '<div class="brand-card">' +
      '<div class="rowgap" style="align-items:center;gap:10px">' + brandStar +
      '<div><div style="font-size:1.04rem;font-weight:800">' + esc(APP_NAME) + ' <span class="chip amber" style="font-size:.7rem;vertical-align:1px">' + esc(APP_VERSION) + '</span></div>' +
      '<div class="tiny" style="color:var(--primary-dark);font-weight:700;margin-top:2px">✦ ' + esc(APP_BRAND) + '（病友群公益出品）</div></div></div>' +
      '<div class="tiny muted" style="margin-top:7px">' + esc(brandTagline) + '</div>' +
    '</div>' +
    '<div class="setrow" data-act="showCommunity"><span class="ic">💛</span><div class="bd"><div class="tt">关注「胶友互助 · 微光同行」官方社群与分享</div><div class="sub">微信公众号「胶友互助」· 小红书「只道寻常」· 一键免费分享给病友</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="showHelp"><span class="ic">📖</span><div class="bd"><div class="tt">使用指南（3分钟上手）</div><div class="sub">' + esc(APP_VERSION) + ' 治疗路线、专病追踪、问诊小抄与数据说明</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="showDisclaimer"><span class="ic">⚖️</span><div class="bd"><div class="tt">隐私与免责声明</div><div class="sub">数据仅存本机；不构成医疗建议</div></div><span class="ar">›</span></div>');
  return html;
}

Actions.profileEdit = () => {
  const p = S.patient || {};
  const pf = Object.assign({}, emptyProfile(), p.profile || {});
  openForm({
    title: '患者专病档案',
    fields: [
      { key: 'name', label: '姓名（或昵称）', type: 'text', value: p.name || '' },
      { key: 'gender', label: '性别', type: 'select', options: ['', '男', '女'], value: p.gender || '' },
      { key: 'birth', label: '出生日期', type: 'text', value: p.birth || '', placeholder: '支持 1964-02-18 / 1964年2月18日 / 19640218' },
      { key: 'phone', label: '联系电话（可选）', type: 'text', value: p.phone || '' },

      { type: 'collapse', label: '🧬 病理与分子分型（自动匹配治疗路线）', open: true },
      { key: 'whoGrade', label: 'WHO 分级', type: 'select', value: pf.whoGrade || '', options: [
        { v: '', t: '未明确' }, { v: '1', t: 'WHO 1级' }, { v: '2', t: 'WHO 2级' }, { v: '3', t: 'WHO 3级' }, { v: '4', t: 'WHO 4级' }
      ] },
      { key: 'subtype', label: '核心分型路径', type: 'select', value: pf.subtype || '', options: [
        { v: '', t: '暂不指定（按分子项自动识别）' },
        { v: 'gbm', t: '胶质母细胞瘤（IDH野生 · 4级）' },
        { v: 'astro_idh', t: '星形细胞瘤（IDH突变 · 2-4级）' },
        { v: 'oligo_1p19q', t: '少突胶质细胞瘤（IDH突变+1p/19q共缺失）' },
        { v: 'dmg_other', t: '中线胶质瘤（H3K27M） / 其他' }
      ] },
      { key: 'idh', label: 'IDH1/2 状态', type: 'select', value: pf.idh || '', options: [
        { v: '', t: '未知' }, { v: 'mutant', t: '突变型 (IDH-mut)' }, { v: 'wildtype', t: '野生型 (IDH-wt)' }
      ] },
      { key: 'mgmt', label: 'MGMT 启动子甲基化', type: 'select', value: pf.mgmt || '', options: [
        { v: '', t: '未知' }, { v: 'methylated', t: '甲基化阳性（化疗敏感性更高）' }, { v: 'unmethylated', t: '非甲基化 / 阴性' }
      ] },
      { key: 'codeletion1p19q', label: '1p/19q 共缺失', type: 'select', value: pf.codeletion1p19q || '', options: [
        { v: '', t: '未知' }, { v: 'yes', t: '共缺失（阳性）' }, { v: 'no', t: '未共缺失（完整）' }
      ] },
      { key: 'tert', label: 'TERT 启动子', type: 'select', value: pf.tert || '', options: [
        { v: '', t: '未知' }, { v: 'mutant', t: '突变阳性' }, { v: 'wildtype', t: '野生型 / 阴性' }
      ] },
      { key: 'h3k27m', label: 'H3K27M 突变', type: 'select', value: pf.h3k27m || '', options: [
        { v: '', t: '未知' }, { v: 'mutant', t: '突变阳性' }, { v: 'wildtype', t: '野生型 / 阴性' }
      ] },
      { key: 'otherMut', label: '其他分子指标 / Ki-67', type: 'text', value: pf.otherMut || '', placeholder: '如：CDKN2A/B缺失、BRAF V600E、Ki-67 约 35%' },

      { type: 'collapse', label: '🏥 部位、切除程度与关键日期', open: true },
      { key: 'side', label: '左右侧别', type: 'select', value: pf.side || '', options: ['', '左', '右', '双侧', '中线'] },
      { key: 'location', label: '解剖部位', type: 'text', value: pf.location || '', placeholder: '如：颞叶 / 额叶 / 顶叶 / 小脑 / 脑干' },
      { key: 'functionalArea', label: '是否累及以下功能区（多选）', type: 'checks', value: pf.functionalArea || [], options: ['运动区', '语言区', '视辐射/视觉区', '丘脑/脑干', '海马/记忆区'] },
      { key: 'resection', label: '手术切除程度', type: 'select', value: pf.resection || '', options: ['', '全切(GTR)', '次全切(STR)', '部分切除', '活检'] },
      { key: 'kps', label: '体能状态 KPS 评分', type: 'select', value: pf.kps || '', options: ['', '100', '90', '80', '70', '60', '50', '≤40'] },
      { key: 'firstFoundDate', label: '初次发现症状/影像日期', type: 'date', value: pf.firstFoundDate || '' },
      { key: 'surgeryDate', label: '最近/初次手术日期', type: 'date', value: p.surgeryDate || '' },
      { key: 'secondSurgeryDate', label: '二次手术日期（如有）', type: 'date', value: pf.secondSurgeryDate || '' },

      { type: 'collapse', label: '📝 摘要文本与过敏史（兼容自由描述）', open: false },
      { key: 'diagnosis', label: '诊断简述（留空则自动生成）', type: 'text', value: p.diagnosis || '', placeholder: '如：右侧颞叶胶质母细胞瘤（WHO 4级）' },
      { key: 'molecular', label: '分子分型简述（留空则自动汇总）', type: 'text', value: p.molecular || '', placeholder: '如：IDH野生型，MGMT甲基化阳性' },
      { key: 'allergy', label: '过敏史', type: 'text', value: p.allergy || '' },
      { key: 'chronic', label: '慢性病/基础用药', type: 'text', value: p.chronic || '' },
      { key: 'note', label: '备注', type: 'textarea', value: p.note || '', rows: 2 }
    ],
    onSubmit: d => {
      const profile = {
        whoGrade: d.whoGrade || '',
        subtype: d.subtype || '',
        idh: d.idh || '',
        mgmt: d.mgmt || '',
        codeletion1p19q: d.codeletion1p19q || '',
        tert: d.tert || '',
        h3k27m: d.h3k27m || '',
        otherMut: (d.otherMut || '').trim(),
        location: (d.location || '').trim(),
        side: d.side || '',
        functionalArea: Array.isArray(d.functionalArea) ? d.functionalArea : [],
        resection: d.resection || '',
        kps: d.kps || '',
        firstFoundDate: d.firstFoundDate || '',
        secondSurgeryDate: d.secondSurgeryDate || ''
      };
      let diag = (d.diagnosis || '').trim();
      if (!diag) {
        const subNm = (PATHWAY_SUBTYPES.find(x => x.id === profile.subtype) || {}).short || '';
        const segs = [profile.side && profile.side !== '中线' ? profile.side + '侧' : profile.side, profile.location, subNm || (profile.whoGrade ? '脑胶质瘤' : ''), profile.whoGrade ? '（WHO ' + profile.whoGrade + '级）' : ''].filter(Boolean);
        diag = segs.join('');
      }
      let mol = (d.molecular || '').trim();
      if (!mol) {
        const ms = [];
        if (profile.idh) ms.push(profile.idh === 'mutant' ? 'IDH突变' : 'IDH野生');
        if (profile.mgmt) ms.push(profile.mgmt === 'methylated' ? 'MGMT甲基化阳性' : 'MGMT非甲基化');
        if (profile.codeletion1p19q) ms.push(profile.codeletion1p19q === 'yes' ? '1p/19q共缺失' : '1p/19q未共缺失');
        if (profile.tert) ms.push('TERT' + (profile.tert === 'mutant' ? '突变' : '野生'));
        if (profile.h3k27m === 'mutant') ms.push('H3K27M突变');
        if (profile.otherMut) ms.push(profile.otherMut);
        mol = ms.join('，');
      }
      S.patient = {
        name: (d.name || '').trim(),
        gender: d.gender || '',
        birth: normDate(d.birth),
        phone: (d.phone || '').trim(),
        diagnosis: diag,
        molecular: mol,
        surgeryDate: d.surgeryDate || '',
        allergy: (d.allergy || '').trim(),
        chronic: (d.chronic || '').trim(),
        note: d.note || '',
        profile
      };
      if (!S.patient.profile.subtype) inferProfileFromText(S.patient.diagnosis, S.patient.molecular, S.patient.profile);
      const missWin = S.patient.surgeryDate && !(S.dates || []).some(x => /72h|放疗评估/.test(x.title || ''));
      toast(missWin ? '档案已保存（可到「指南 → 治疗路线」一键同步关键时间窗）' : '档案已保存');
    }
  });
};

Actions.bigFont = el => {
  S.settings.bigFont = el.checked;
  document.documentElement.classList.toggle('big', el.checked);
  save(); toast(el.checked ? '大字模式已开启（全站生效）' : '已恢复正常字号');
};
Actions.medNotifyToggle = async el => {
  S.settings.medNotify = !!el.checked;
  saveNow();
  if (typeof syncMedNotifications === 'function') await syncMedNotifications(false);
};
Actions.medNotifySync = () => { if (typeof syncMedNotifications === 'function') syncMedNotifications(false); };
Actions.medNotifyTest = () => { if (typeof testMedNotification === 'function') testMedNotification(); };
Actions.medExactAlarm = () => { if (typeof requestExactAlarmSetting === 'function') requestExactAlarmSetting(); };

function expJson(lite) {
  S.settings = S.settings || {};
  S.settings.lastBackupAt = Date.now();
  saveNow();
  let data = S;
  if (lite) {
    data = JSON.parse(JSON.stringify(S, (k, v) => {
      if (typeof v === 'string' && (v.startsWith('data:image') || v.startsWith('data:application'))) return '__OMITTED_MEDIA__';
      return v;
    }));
  }
  downloadFile('微光同行备份-' + (lite ? '轻量-' : '') + todayStr() + '.json', JSON.stringify(data), 'application/json');
  toast('已导出，请保存到微信收藏或网盘');
  if (current.view === 'settings') render({ keepScroll: true });
}
Actions.expJson = () => expJson(false);
Actions.expJsonLite = () => expJson(true);

/* 轻量备份导入到同机时，按记录 ID 自动保留本地原有 data: 附件 */
function preserveLocalMediaOnLiteImport(imported, prev) {
  if (!imported || !prev) return 0;
  let restoredCount = 0;
  const keepFromPrev = (impList, prevList, subKey) => {
    if (!Array.isArray(impList) || !Array.isArray(prevList)) return;
    const map = {};
    prevList.forEach(x => { if (x && x.id) map[x.id] = x; });
    impList.forEach(item => {
      if (!item) return;
      const old = item.id && map[item.id];
      if (Array.isArray(item.images) && item.images.some(u => OMITTED_RE.test(String(u || ''))) && old && Array.isArray(old.images)) {
        const validPrev = old.images.filter(u => typeof u === 'string' && u.startsWith('data:'));
        if (validPrev.length) {
          item.images = validPrev.slice();
          restoredCount += validPrev.length;
        }
      }
      if (subKey && Array.isArray(item[subKey]) && old && Array.isArray(old[subKey])) {
        keepFromPrev(item[subKey], old[subKey], null);
      }
    });
  };
  keepFromPrev(imported.labs, prev.labs, null);
  keepFromPrev(imported.symptoms, prev.symptoms, null);
  keepFromPrev(imported.timeline, prev.timeline, 'docs');
  keepFromPrev(imported.costs, prev.costs, null);
  keepFromPrev(imported.memos, prev.memos, null);
  keepFromPrev(imported.files, prev.files, null);
  if (imported.memory && prev.memory) keepFromPrev(imported.memory.items, prev.memory.items, null);
  return restoredCount;
}

Actions.impJson = () => {
  mountFileInput({ accept: '.json,application/json' }, inp => {
    const f = inp.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const rawText = String(r.result || '');
        const hasOmitted = rawText.includes('__OMITTED_MEDIA__') || rawText.includes('[文件已省略]');
        const data = JSON.parse(rawText);
        if (!data || typeof data !== 'object' || (!('version' in data) && !Array.isArray(data.labs) && !Array.isArray(data.timeline) && !Array.isArray(data.meds))) {
          throw new Error('bad');
        }
        const tipLite = hasOmitted ? '<br><span class="tiny" style="color:var(--warn)">检测到这是轻量备份（不含照片）：将自动保留本机对应记录原有照片，不会产生损坏占位图。</span>' : '';
        confirmSheet('导入将<b>覆盖</b>当前全部数据（' + new Date(data.createdAt || Date.now()).toLocaleString() + ' 的备份，含 ' + (data.labs || []).length + ' 条检查等）。确定继续？' + tipLite, () => {
          const kept = hasOmitted ? preserveLocalMediaOnLiteImport(data, S) : 0;
          S = migrateV1ToV2(data);
          S.settings.isSample = false;
          ensureDefaults();
          saveNow(); render();
          toast(kept ? ('导入成功 ✓（保留本机原有 ' + kept + ' 个附件）') : '导入成功并已兼容升级 ✓');
        }, '覆盖导入');
      } catch (e) { toast('文件无效，请选择本工具导出的 JSON 备份', 'danger'); }
    };
    r.readAsText(f);
  });
};

Actions.snapNew = () => {
  openSheet('<div class="sheet-head"><b>🗄️ 存档快照</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad">' +
    '<div class="rowgap" style="margin-bottom:12px"><button class="btn" type="button" data-act="snapCreate">＋ 创建当前快照</button></div><div id="snapList">加载中…</div></div>');
  drawSnaps();
};
async function drawSnaps() {
  const el = $('#snapList');
  if (!el) return;
  let snaps = [];
  try { snaps = idb ? await idbAll('snaps') : []; } catch (_) { }
  snaps.sort((a, b) => b.at - a.at);
  el.innerHTML = snaps.length ? snaps.map(s => {
    const st = s.state || {};
    return '<div class="item"><span class="ic">🗄️</span><div class="bd"><div class="tt">' + esc(s.name) + '</div><div class="sub">' + new Date(s.at).toLocaleString() + ' · ' + (st.labs || []).length + '检查 / ' + (st.costs || []).length + '花费</div></div>' +
      '<span class="rt"><span class="rowgap"><button class="chip green" data-act="snapRestore" data-id="' + s.id + '">恢复</button><button class="chip" data-act="snapDl" data-id="' + s.id + '">下载</button><button class="chip red" data-act="snapDel" data-id="' + s.id + '">删</button></span></span></div>';
  }).join('')
    : emptyBox('🗄️', '还没有快照。重大节点（手术出院、每完成一个周期）建议存档一次');
  window._snaps = snaps;
}
Actions.snapCreate = async () => {
  const name = '存档 ' + todayStr();
  try {
    if (!idb) { toast('本机不支持快照，请使用导出备份', 'warn'); return; }
    await idbPut('snaps', null, { id: uid(), name, at: Date.now(), state: JSON.parse(JSON.stringify(S)) });
    toast('快照已创建 ✓');
    drawSnaps();
  } catch (e) { toast('创建失败：数据可能过大，请用导出备份', 'warn'); }
};
Actions.snapRestore = el => {
  const s = (window._snaps || []).find(x => x.id === el.dataset.id);
  if (!s) return;
  confirmSheet('恢复到「' + esc(s.name) + '」？当前数据将被覆盖。', () => {
    S = migrateV1ToV2(JSON.parse(JSON.stringify(s.state)));
    ensureDefaults(); saveNow(); closeModal(); render(); toast('已恢复到该快照');
  }, '恢复');
};
Actions.snapDl = el => {
  const s = (window._snaps || []).find(x => x.id === el.dataset.id);
  if (!s) return;
  downloadFile(s.name + '.json', JSON.stringify(s.state), 'application/json');
};
Actions.snapDel = el => {
  confirmSheet('删除该快照？', async () => {
    if (idb) await idbDel('snaps', el.dataset.id);
    toast('快照已删除');
    setTimeout(() => Actions.snapNew(), 220);
  });
};
Actions.labCsv2 = () => Actions.labCsv();
Actions.costCsv2 = () => Actions.costCsv();

Actions.loadSample = () => {
  confirmSheet('载入 ' + esc(APP_VERSION) + ' 示例数据（陈建国先生家的完整演示病程）到当前数据中？示例数据用于了解功能，体验后可在首页或「我的」一键清空。', () => {
    const sd = sampleData();
    ['phases', 'labs', 'meds', 'medLogs', 'symptoms', 'timeline', 'costs', 'memos', 'dates'].forEach(k => { S[k] = (S[k] || []).concat(sd[k]); });
    if (!S.patient.name) S.patient = sd.patient;
    if (!S.treatments || (!S.treatments.rt.enabled && !S.treatments.ttf.enabled && !(S.treatments.steroids.steps || []).length)) {
      S.treatments = sd.treatments;
    }
    if (!S.memory.items.length) S.memory = sd.memory;
    S.settings = S.settings || {};
    S.settings.isSample = true;
    S.initialized = true;
    save(); closeModal(); render(); toast(APP_VERSION + ' 示例数据已载入');
  }, '载入', false);
};
Actions.wipeAll = () => {
  confirmSheet('⚠️ 将清空全部数据且不可恢复！确定前请确认已导出备份。', () => {
    confirmSheet('再次确认：真的要清空全部数据吗？', () => {
      S = defaultState();
      S.settings.isSample = false;
      ensureDefaults(); saveNow(); render(); toast('已清空');
    }, '全部清空');
  }, '继续', true);
};
Actions.showHelp = () => {
  openSheet('<div class="sheet-head"><b>📖 使用指南（' + esc(APP_VERSION) + ' · 3分钟上手）</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad kb-body" style="display:block">' +
    '<p><b>🏠 今日（家属驾驶舱）</b><br>顶部查看本机存储/备份状态、治疗阶段与当前路线站；突发情况点「🚨 6类急救速查」。中段自动汇总<b>30天内血象预警 + 发烧↔中性粒联动 + 关键时间窗雷达 + 倒数与药量预警</b>，每日只需勾选「今日用药」与「今日日程」。</p>' +
    '<p><b>📋 病程（全周期医疗档案 + 一键小抄）</b><br>支持顶部站内全局搜索；「📄 生成问诊小抄」一键汇总分子分型、在用药物、近3次化验与症状，支持匿名脱敏复制/打印。「专病治疗追踪」专门记录放疗次数、TTFields 每日佩戴时长与激素减量步骤。</p>' +
    '<p><b>🧭 指南（分型导航 · 假性进展鉴别 · 禁忌与康复引擎）</b><br>按 WHO 分型自动匹配 8 站治疗路线（含关键时间窗自动雷达与可勾选必带资料清单）；收录 20 类专病症状分级处置卡、<b>交互式假性进展/坏死鉴别向导 + 6 类 MRI 对比表</b>、<b>36 词饮食药物禁忌个性化速查</b>以及 <b>6 大可打卡康复护理包（支持一键加入今日日程）</b>。</p>' +
    '<p><b>🩸 化验、💊 用药与 ⚡ 症状闭环</b><br>拍照或粘贴化验文字自动解析；服药支持 0.25 粒递增（如地塞米松 0.5 片）与周期休药余量推算；记录症状后立刻弹出分级处置与急诊红线卡。</p>' +
    '<p><b>💛 患者端（大字提示卡 · 安抚 · 记忆守护）</b><br>每日提示卡支持全屏勾选与床头打印；安抚模式提供 4 秒吸气 / 6 秒呼气渐进光圈；记忆守护把<b>随身防走失卡</b>和<b>家中贵重物品位置</b>严格分开打印。</p>' +
    '<p><b>🔒 数据安全与免责</b><br>纯本地运行、零联网上传，导出 CSV 自带 UTF-8 BOM；请每周期导出备份存微信收藏或网盘。工具内容仅供参考，<b>所有用药与诊疗决策务必遵从主治医生意见</b>。</p></div>');
};
Actions.showDisclaimer = () => {
  openSheet('<div class="sheet-head"><b>⚖️ 隐私与免责声明</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad kb-body" style="display:block">' +
    '<p><b>隐私</b>：本工具为纯本地应用，患者档案、病历照片、检查数据等全部信息仅存储在您本设备的浏览器数据库中，开发者与任何第三方均无法获取。请勿在公共设备上使用；设备丢失前请做好备份清除。</p>' +
    '<p><b>免责</b>：本工具由病友社群开发，标注“胶友互助 · 微光同行病友群工具”。工具内的参考范围、分型路线、处置原则与知识文章均依据公开临床指南与社群经验整理，<b>仅供参考，不构成医疗建议或诊断依据</b>。任何用药调整、治疗方案变化，请务必以主治医生的意见为准。出现急症（高热、癫痫持续、意识障碍等）请立即就医或拨打 120。</p>' +
    '<p><b>数据</b>：请定期使用“导出备份”功能。因浏览器数据清除、设备损坏导致的数据丢失，工具方无法恢复。</p></div>');
};
