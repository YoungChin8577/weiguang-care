'use strict';
/* ============ 我的：患者档案 / 数据管理 / 关于 ============ */
Routes.settings = { title: '我的', tab: 'settings', render: renderSettings };

function renderSettings() {
  const p = S.patient || {};
  let html = '';
  html += '<div class="sec-title">患者档案</div>';
  html += card('',
    '<div class="setrow" data-act="profileEdit"><span class="ic">👤</span><div class="bd"><div class="tt">' + (p.name ? esc(p.name) : '完善患者档案') + '</div>' +
    '<div class="sub">' + esc([p.gender, p.diagnosis ? p.diagnosis.slice(0, 20) + (p.diagnosis.length > 20 ? '…' : '') : '', p.molecular ? p.molecular.slice(0, 14) + '…' : ''].filter(Boolean).join(' · ') || '诊断、分子分型、过敏史、手术日期') + '</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="goto" data-view="memory"><span class="ic">🧠</span><div class="bd"><div class="tt">记忆守护</div><div class="sub">应急身份卡、重要物品登记</div></div><span class="ar">›</span></div>');
  html += '<div class="sec-title">标签管理</div>';
  html += card('',
    '<div class="setrow" data-act="goto" data-view="tags"><span class="ic">🏷</span><div class="bd"><div class="tt">标签管理</div><div class="sub">' +
    TAG_KINDS.map(k => k.name + ' ' + tagList(k.key).length).join(' · ') + '</div></div><span class="ar">›</span></div>');
  html += '<div class="sec-title">数据管理（重要：请定期备份）</div>';
  html += card('',
    '<div class="setrow" data-act="expJson"><span class="ic">📤</span><div class="bd"><div class="tt">导出全部数据（JSON·含照片）</div><div class="sub">完整备份，可导入到任何一台设备恢复</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="expJsonLite"><span class="ic">📤</span><div class="bd"><div class="tt">导出数据（不含照片·轻量）</div><div class="sub">仅文字数据，文件小，适合日常频繁备份</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="impJson"><span class="ic">📥</span><div class="bd"><div class="tt">导入备份（JSON）</div><div class="sub">导入将<b>覆盖</b>当前全部数据，请先确认已导出</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="snapNew"><span class="ic">🗄️</span><div class="bd"><div class="tt">存档快照</div><div class="sub">在本机创建/恢复/下载数据存档点</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="labCsv2"><span class="ic">🩸</span><div class="bd"><div class="tt">导出检查记录 CSV</div><div class="sub">Excel可打开，复查/报销用</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="costCsv2"><span class="ic">💰</span><div class="bd"><div class="tt">导出花费台账 CSV</div><div class="sub">Excel可打开，含分类合计</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="loadSample"><span class="ic">🧪</span><div class="bd"><div class="tt">载入示例数据</div><div class="sub">看看各项功能长什么样（会并入现有数据）</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="wipeAll"><span class="ic">🗑️</span><div class="bd"><div class="tt" style="color:var(--danger)">清空全部数据</div><div class="sub">不可恢复，请先导出备份</div></div><span class="ar">›</span></div>');
  html += '<div class="sec-title">显示</div>';
  html += card('',
    '<label class="fldswitch" style="margin:0"><span style="font-size:14.5px;font-weight:600">🔍 大字模式（放大12%）</span><input type="checkbox" class="sw" data-act="bigFont" ' + (S.settings.bigFont ? 'checked' : '') + '></label>');
  html += '<div class="sec-title">关于</div>';
  html += card('',
    '<div style="text-align:center;padding:6px 0 10px"><div style="font-size:34px">🌟</div><b style="font-size:16px">' + esc(APP_NAME) + '</b>' +
    '<div class="tiny muted" style="margin-top:4px">' + esc(APP_VERSION) + ' · <span class="chip amber" style="font-size:10px">' + esc(APP_BRAND) + '</span></div></div>' +
    '<div class="setrow" data-act="showHelp"><span class="ic">📖</span><div class="bd"><div class="tt">使用指南</div><div class="sub">手机怎么用、数据在哪、OCR是什么</div></div><span class="ar">›</span></div>' +
    '<div class="setrow" data-act="showDisclaimer"><span class="ic">⚖️</span><div class="bd"><div class="tt">隐私与免责声明</div><div class="sub">数据仅存本机；不构成医疗建议</div></div><span class="ar">›</span></div>');
  return html;
}
Actions.profileEdit = () => {
  const p = S.patient || {};
  openForm({
    title: '患者档案',
    fields: [
      { key: 'name', label: '姓名', type: 'text', value: p.name || '' },
      { key: 'gender', label: '性别', type: 'select', options: ['', '男', '女'], value: p.gender || '' },
      { key: 'birth', label: '出生日期', type: 'text', value: p.birth || '', placeholder: '可自由输入：1964-02-18 / 1964年2月18日 / 19640218' },
      { key: 'diagnosis', label: '诊断', type: 'text', value: p.diagnosis || '', placeholder: '如：右颞叶胶质母细胞瘤（WHO 4级）' },
      { key: 'molecular', label: '分子分型', type: 'text', value: p.molecular || '', placeholder: '如：IDH野生型，MGMT甲基化阳性' },
      { key: 'surgeryDate', label: '手术日期', type: 'date', value: p.surgeryDate || '' },
      { key: 'allergy', label: '过敏史', type: 'text', value: p.allergy || '' },
      { key: 'chronic', label: '慢性病/其他用药', type: 'text', value: p.chronic || '' },
      { key: 'note', label: '备注', type: 'textarea', value: p.note || '', rows: 2 }
    ],
    onSubmit: d => { d.birth = normDate(d.birth); S.patient = d; toast('档案已保存'); }
  });
};
Actions.bigFont = el => {
  S.settings.bigFont = el.checked;
  document.body.classList.toggle('big', el.checked);
  save(); toast(el.checked ? '大字模式已开启' : '已恢复正常字号');
};
function expJson(lite) {
  let data = S;
  if (lite) {
    data = JSON.parse(JSON.stringify(S, (k, v) => {
      if (typeof v === 'string' && (v.startsWith('data:image') || v.startsWith('data:application'))) return '[文件已省略]';
      return v;
    }));
  }
  downloadFile('微光同行备份-' + (lite ? '轻量-' : '') + todayStr() + '.json', JSON.stringify(data), 'application/json');
  toast('已导出，请保存到微信/网盘');
}
Actions.expJson = () => expJson(false);
Actions.expJsonLite = () => expJson(true);
Actions.impJson = () => {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => {
    const f = inp.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = JSON.parse(r.result);
        if (!data || typeof data !== 'object' || !('version' in data)) throw new Error('bad');
        confirmSheet('导入将<b>覆盖</b>当前全部数据（' + new Date(data.createdAt || Date.now()).toLocaleString() + ' 的备份，含' + (data.labs || []).length + '条检查等）。确定继续？', () => {
          S = data;
          ensureDefaults();
          saveNow(); render(); toast('导入成功 ✓');
        }, '覆盖导入');
      } catch (e) { toast('文件无效，请选择本工具导出的JSON', 'danger'); }
    };
    r.readAsText(f);
  };
  inp.click();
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
  el.innerHTML = snaps.length ? snaps.map(s =>
    '<div class="item"><span class="ic">🗄️</span><div class="bd"><div class="tt">' + esc(s.name) + '</div><div class="sub">' + new Date(s.at).toLocaleString() + ' · ' + (s.state.labs || []).length + '检查 / ' + (s.costs || []).length + '花费</div></div>' +
    '<span class="rt"><span class="rowgap"><button class="chip green" data-act="snapRestore" data-id="' + s.id + '">恢复</button><button class="chip" data-act="snapDl" data-id="' + s.id + '">下载</button><button class="chip red" data-act="snapDel" data-id="' + s.id + '">删</button></span></span></div>').join('')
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
    S = JSON.parse(JSON.stringify(s.state));
    ensureDefaults(); saveNow(); closeModal(); render(); toast('已恢复');
  }, '恢复');
};
Actions.snapDl = el => {
  const s = (window._snaps || []).find(x => x.id === el.dataset.id);
  if (!s) return;
  downloadFile(s.name + '.json', JSON.stringify(s.state), 'application/json');
};
Actions.snapDel = el => {
  confirmSheet('删除该快照？', async () => { if (idb) await idbDel('snaps', el.dataset.id); drawSnaps(); });
};
Actions.labCsv2 = () => Actions.labCsv();
Actions.costCsv2 = () => Actions.costCsv();
Actions.loadSample = () => {
  confirmSheet('载入示例数据（陈阿姨家的完整示例）到当前数据中？示例数据用于了解功能，之后可清空。', () => {
    const sd = sampleData();
    ['phases', 'labs', 'meds', 'medLogs', 'symptoms', 'timeline', 'costs', 'memos', 'dates'].forEach(k => { S[k] = (S[k] || []).concat(sd[k]); });
    if (!S.patient.name) S.patient = sd.patient;
    if (!S.memory.items.length) S.memory = sd.memory;
    S.initialized = true;
    save(); closeModal(); render(); toast('示例数据已载入');
  }, '载入', false);
};
Actions.wipeAll = () => {
  confirmSheet('⚠️ 将清空全部数据且不可恢复！确定前请确认已导出备份。', () => {
    confirmSheet('再次确认：真的要清空全部数据吗？', () => {
      S = defaultState();
      ensureDefaults(); saveNow(); render(); toast('已清空');
    }, '全部清空');
  }, '继续', true);
};
Actions.showHelp = () => {
  openSheet('<div class="sheet-head"><b>📖 使用指南（3分钟上手）</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad kb-body" style="display:block">' +
    '<p><b>🏠 每天：看首页就够了</b><br>首页从上到下：提醒中心（复查倒数 · 药品余量预警）→ 健康预警（根据最近化验自动生成）→ 今日用药打卡 → 今日日程勾选。点"快速记录"能随手记化验/体温/症状/花费。</p>' +
    '<p><b>🩸 每次化验后</b><br>记录 → 检查记录 → 拍照识别（自动填数值，也支持粘贴文字）→ 核对保存。保存后自动给出：异常预警、替莫唑胺剂量参考、骨髓抑制/肝损分级应对卡（用药与就医提示）。报销复查用：一键导出CSV。</p>' +
    '<p><b>💊 药品与余量</b><br>药品管理 → 新增药品：选每日几次（1~3）、每次几片/粒/袋（1~5），自动生成服药时刻。填"当前余量"并选预警模式（按用量推算剩≤N天预警，或每N天提醒），以后每次打卡自动扣余量，快吃完首页自动提醒（自费药会标注）。替莫唑胺可选5+23/每日小剂量/7+7模式，自动算周期。暂时停吃的药，把"用法 / 周期模式"设为"暂停使用"（或直接点"停用"）即可：不打卡、不扣余量，会归入「已停用」列表。</p>' +
    '<p><b>⚡ 症状与住院门诊</b><br>症状记录：点症状类型快速记录，好转后补"恢复记录"。住院/门诊：诊疗时间线新增记录，可填总费用/个人支付（自动同步花费台账）、添加费用分项（自费金额逐笔入台账）、存档发票/病历/诊断证明照片。</p>' +
    '<p><b>💰 花费台账</b><br>一笔花费可关联住院/门诊与治疗阶段，可拆多笔子费用（护工费按周、餐食费、耗材费…）自动汇总；报销理赔时一键导出CSV。</p>' +
    '<p><b>💛 患者端</b><br>大字提示卡给患者看（吃饭/吃药/睡觉勾选 + 下一颗药提醒 + 一键呼家人，可打印贴床头）；烦躁时用"安抚模式"跟着呼吸圈平静；记忆守护存应急身份卡与重要物品位置（防走失）。</p>' +
    '<p><b>📚 知识库</b><br>15篇照护经验（血象监测、癫痫应对、dGRE指南要点、化疗症状应对速查等），支持粘贴导入病友群/WPS内容沉淀为专属知识。</p>' +
    '<p><b>🔒 数据安全（重要）</b><br>数据只存本机浏览器，不上传任何服务器。建议：每完成一个化疗周期做一次"存档快照"，每月"导出全部数据"到微信收藏/网盘；换手机用"导入备份"一键恢复。</p>' +
    '<p><b>⚖️ 提醒</b><br>所有提示仅供照护参考，用药与治疗调整务必遵从主治医生意见。</p></div>');
};
Actions.showDisclaimer = () => {
  openSheet('<div class="sheet-head"><b>⚖️ 隐私与免责声明</b><button type="button" class="xbtn" data-act="modalClose">✕</button></div><div class="pad kb-body" style="display:block">' +
    '<p><b>隐私</b>：本工具为纯本地应用，患者档案、病历照片、检查数据等全部信息仅存储在您本设备的浏览器数据库中，开发者与任何第三方均无法获取。请勿在公共设备上使用；设备丢失前请做好备份清除。</p>' +
    '<p><b>免责</b>：本工具由病友社群开发，标注"胶友互助 · 微光同行病友群工具"。工具内的参考范围、用药提示、知识文章均依据公开的药品说明书、指南与社群经验整理，<b>仅供参考，不构成医疗建议或诊断依据</b>。任何用药调整、治疗方案变化，请务必以主治医生的意见为准。出现急症（高热、癫痫持续、意识障碍等）请立即就医。</p>' +
    '<p><b>数据</b>：请定期使用"导出备份"功能。因浏览器数据清除、设备损坏导致的数据丢失，工具方无法恢复。</p></div>');
};
