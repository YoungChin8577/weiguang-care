'use strict';
/* ============ 照护知识库（内置 + 可导入WPS内容） ============ */
Routes.knowledge = { title: '照护知识库', tab: 'knowledge', render: renderKnowledge };
const KBQ = { q: '', open: {} };

function renderKnowledge() {
  const q = KBQ.q.trim().toLowerCase();
  let html = card('📚 照护知识库',
    '<p class="small muted" style="margin:0 0 8px">胶质瘤照护核心经验：血象监测、用药注意、癫痫应对、饮食营养、就医沟通…</p>' +
    '<input type="text" id="kbSearch" placeholder="🔍 搜索关键词，如：癫痫 / 血象 / 减量" value="' + esc(KBQ.q) + '" style="width:100%;border:1.5px solid #dde4e2;border-radius:11px;padding:9px 12px;background:#fbfdfc">' +
    '<div class="rowgap" style="margin-top:10px"><button class="btn ghost" data-act="kbImport">📥 粘贴导入（如WPS知识库内容）</button></div>');
  const builtIn = KB_ARTICLES.filter(a => !q || (a.title + a.body).toLowerCase().includes(q));
  const custom = (S.knowledge.custom || []).filter(a => !q || (a.title + a.body).toLowerCase().includes(q));
  html += builtIn.length || custom.length ? card('', builtIn.map(a =>
    '<div class="kb-item' + (KBQ.open[a.id] ? ' open' : '') + '"><div class="kb-head" data-act="kbToggle" data-id="' + a.id + '"><span>' + a.emoji + '</span><span class="tt">' + esc(a.title) + '</span><span class="ar">›</span></div><div class="kb-body">' + a.body + '</div></div>').join('') +
    (custom.length ? '<div class="fhead" style="margin-left:0">📥 导入的文章</div>' + custom.map(a =>
      '<div class="kb-item' + (KBQ.open[a.id] ? ' open' : '') + '"><div class="kb-head" data-act="kbToggle" data-id="' + a.id + '"><span>📄</span><span class="tt">' + esc(a.title) + '</span><span class="ar">›</span></div>' +
      '<div class="kb-body">' + esc(a.body).replace(/\n/g, '<br>') +
      '<div class="rowgap" style="margin-top:8px"><button class="btn ghost mini" data-act="kbEdit" data-id="' + a.id + '">编辑</button><button class="btn plain mini" data-act="kbDel" data-id="' + a.id + '">删除</button></div></div></div>').join('') : ''))
    : card('', emptyBox('📚', '没有匹配的文章'));
  html += '<p class="tiny muted" style="text-align:center">知识内容依据药品说明书、STUPP方案通行实践与病友社群经验整理，不构成医疗建议，一切以主治医生意见为准。</p>';
  return html;
}
Routes.knowledge.after = () => {
  const inp = $('#kbSearch');
  if (inp) inp.oninput = () => { KBQ.q = inp.value; const main = $('#main'); const pos = window.scrollY; main.innerHTML = Routes.knowledge.render({}) + '<footer class="foot"><b>胶友互助 · 微光同行病友群工具</b><br>数据仅保存在本机 · 内容不构成医疗建议 · 请务必遵从主治医生意见</footer>'; window.scrollTo(0, pos); const inp2 = $('#kbSearch'); inp2.focus(); inp2.setSelectionRange(inp2.value.length, inp2.value.length); };
};
Actions.kbToggle = el => {
  const item = el.closest('.kb-item');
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
  confirmSheet('确定删除该文章吗？', () => { delById(S.knowledge.custom || [], el.dataset.id); save(); render(); toast('已删除'); });
};
