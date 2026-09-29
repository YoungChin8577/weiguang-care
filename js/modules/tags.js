'use strict';
/* ============ 标签管理（「我的」下）：集中维护各模块的分类标签 ============
   背景：V1.7 把药品标签入口放在用药列表筛选条末尾，标签一多就把「🏷 标签管理」
   挤出屏幕，用户找不到入口。故把标签管理统一收到「我的 → 标签管理」下，
   按模块分子项（药品标签 / 花费分类 / 子费用类型 / 资料库分类 / 检查记录类型 / 备忘分组）。
   两类引用方式的差异见 js/data.js 的 TAG_KINDS 注释。 */
Routes.tags = { title: '标签管理', tab: 'settings', back: true, render: renderTags, after: afterTags };
/* 输入框回车即添加：main 内容每次 render 都会重建，故用 after 钩子绑定。
   子页顶栏标题补上模块名（渲染后覆写），让用户明确自己在改哪一类标签。 */
function afterTags() {
  const m = /^#\/tags\/(.+)$/.exec(location.hash);
  const k = m && TAG_KIND(m[1]);
  if (k) $('#topTitle').textContent = '标签管理 · ' + k.name;
  const inp = $('#tagNewName');
  if (!inp) return;
  const key = inp.dataset.key;
  inp.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    Actions.tagAdd({ dataset: { key } });
  });
}

const TAG_CHIP_CLS = ['blue', 'green', 'amber']; /* 不用 red：red 在本工具里是"危险/自费"语义 */
function tagChipCls(id) { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TAG_CHIP_CLS[h % TAG_CHIP_CLS.length]; }

function renderTags(params) {
  const key = params && params.id;
  const k = key ? TAG_KIND(key) : null;
  return k ? renderTagKind(k) : renderTagKindList();
}

/* ---------- 一级：各类标签一览 ---------- */
function renderTagKindList() {
  let html = card('🏷 标签管理',
    '<p class="small muted" style="margin:0 0 4px">在这里统一维护各模块的分类标签：<b>新增、改名、调整顺序、删除</b>。' +
    '改过的名字会同步到已用它的记录；删标签前会提示还有多少条记录在用。</p>');
  html += card('', TAG_KINDS.map(k => {
    const n = tagList(k.key).length;
    const users = k.users();
    const used = users.filter(r => (r[k.field] || '').trim() || k.mode === 'id' && r[k.field]).length;
    return '<div class="setrow" data-act="goto" data-view="tags/' + k.key + '"><span class="ic">' + k.icon + '</span>' +
      '<div class="bd"><div class="tt">' + esc(k.name) + '</div><div class="sub">' + n + ' 个标签 · ' + used + ' 条记录已归类</div></div><span class="ar">›</span></div>';
  }).join(''));
  html += '<p class="tiny muted" style="margin:10px 4px 0">提示：治疗阶段、住院费用分项、资料关键资料类型属于固定选项，不在自定义标签范围内。</p>';
  return html;
}

/* ---------- 二级：某个模块的标签维护 ---------- */
function renderTagKind(k) {
  const list = tagList(k.key);
  const users = k.users();
  let html = card(k.icon + ' ' + esc(k.name),
    '<p class="small muted" style="margin:0 0 10px">' + esc(k.purpose) + '</p>' +
    '<div class="rowgap" style="align-items:center"><input id="tagNewName" data-key="' + k.key + '" placeholder="' + esc(k.placeholder) + '" style="flex:1;min-width:150px">' +
    '<button class="btn mini" type="button" data-act="tagAdd" data-key="' + k.key + '">＋ 添加</button></div>');

  html += list.length ? card('', list.map((t, i) => {
    const n = tagUsageCount(k.key, t);
    return '<div class="item"><span class="ic">' + (i + 1) + '</span>' +
      '<div class="bd"><div class="tt"><span class="chip ' + tagChipCls(t.id) + '">' + esc(t.name) + '</span></div>' +
      '<div class="sub">' + (n ? n + ' 条记录在用' : '暂未被使用') + '</div></div>' +
      '<span class="rt"><span class="rowgap">' +
      (i > 0 ? '<button class="chip" type="button" data-act="tagMove" data-key="' + k.key + '" data-id="' + t.id + '" data-d="-1">↑</button>' : '') +
      (i < list.length - 1 ? '<button class="chip" type="button" data-act="tagMove" data-key="' + k.key + '" data-id="' + t.id + '" data-d="1">↓</button>' : '') +
      '<button class="chip" type="button" data-act="tagRen" data-key="' + k.key + '" data-id="' + t.id + '">改名</button>' +
      '<button class="chip red" type="button" data-act="tagDel" data-key="' + k.key + '" data-id="' + t.id + '">删除</button>' +
      '</span></span></div>';
  }).join('')) : card('', emptyBox('🏷', '这类标签已全部清空，可点上方「＋ 添加」新建'));

  /* 使用概况：哪些记录还没归类，帮用户判断该不该建标签 */
  const empty = users.filter(r => {
    const v = r[k.field];
    return k.mode === 'id' ? !v : !(v || '').trim();
  }).length;
  html += card('📊 使用概况',
    '<div class="small" style="line-height:2">共 <b>' + users.length + '</b> 条记录，其中 <b>' + (users.length - empty) + '</b> 条已归类' +
    (empty ? '，<b>' + empty + '</b> 条未归类' : '') + '</div>' +
    '<p class="tiny muted" style="margin:8px 0 0">' +
    (k.mode === 'id'
      ? '删除标签后，用它的记录会变为「未分类」（数据不丢，可再指派）。'
      : '这类标签直接存在记录的字段里：改名会同步改掉已用它的记录；仍有记录在用时会提示，建议先改记录的分类再删。') + '</p>');
  return html;
}

function tagKeyOf(el) { return TAG_KIND(el.dataset.key) ? el.dataset.key : null; }

Actions.tagAdd = el => {
  const key = tagKeyOf(el);
  if (!key) return;
  const inp = $('#tagNewName');
  const name = ((inp && inp.value) || '').trim();
  if (!name) { toast('请输入标签名', 'warn'); return; }
  if (tagList(key).some(t => t.name === name)) { toast('已有同名标签', 'warn'); return; }
  const k = TAG_KIND(key);
  S[key].push({ id: k.mode === 'id' ? uid() : key + '-' + Date.now().toString(36), name });
  save(); render(); toast('已添加「' + name + '」');
};
Actions.tagRen = el => {
  const key = tagKeyOf(el); if (!key) return;
  const t = tagList(key).find(x => x.id === el.dataset.id);
  if (!t) return;
  const n = tagUsageCount(key, t);
  openForm({
    title: '标签改名',
    fields: [{ key: 'name', label: '标签名称', type: 'text', value: t.name, required: true,
      hint: n ? '改名后，正在使用它的 ' + n + ' 条记录会一起改成新名字' : '' }],
    onSubmit: d => {
      const name = (d.name || '').trim();
      if (!name) { toast('标签名不能为空', 'warn'); return false; }
      if (tagList(key).some(x => x.name === name && x.id !== t.id)) { toast('已有同名标签', 'warn'); return false; }
      const c = renameTag(key, t, name);
      toast(c ? '已改名，并同步更新 ' + c + ' 条记录' : '已改名');
    }
  });
};
Actions.tagDel = el => {
  const key = tagKeyOf(el); if (!key) return;
  const t = tagList(key).find(x => x.id === el.dataset.id);
  if (!t) return;
  const n = tagUsageCount(key, t);
  const k = TAG_KIND(key);
  let msg = '删除标签「' + esc(t.name) + '」？';
  if (n) {
    msg += k.mode === 'id'
      ? '<br><span class="tiny muted">正在使用它的 ' + n + ' 条记录会变为「未分类」，数据不会丢。</span>'
      : '<br><span class="tiny muted">⚠️ 还有 ' + n + ' 条记录在用这个分类；删除后这些记录的分类会留成空值，建议先把它们改成别的分类。</span>';
  }
  confirmSheet(msg, () => {
    if (k.mode === 'id') k.users().forEach(r => { if (r[k.field] === t.id) r[k.field] = ''; });
    delById(S[key], t.id);
    if (key === 'medTags' && medTagSel === t.id) medTagSel = '';
    save(); render(); toast('已删除标签');
  });
};
Actions.tagMove = el => {
  const key = tagKeyOf(el); if (!key) return;
  const list = S[key];
  const i = list.findIndex(x => x.id === el.dataset.id);
  const j = i + (+el.dataset.d || 0);
  if (i < 0 || j < 0 || j >= list.length) return;
  const tmp = list[i]; list[i] = list[j]; list[j] = tmp; /* 顺序即表单下拉/筛选条的展示顺序 */
  save(); render();
};
