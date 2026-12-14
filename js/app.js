'use strict';
/* ============ 启动 ============ */
async function boot() {
  await initStore();
  ensureDefaults();
  if (!lastHash) { lastHash = location.hash || '#/today'; }
  parseHash();
  render();
  if (typeof initNativeApp === 'function') initNativeApp();
  if (!S.initialized) showWelcome();
}
function showWelcome() {
  const star = typeof BRAND_STAR_SVG === 'function' ? BRAND_STAR_SVG(52) : '<div style="font-size:2.7rem">🌟</div>';
  openSheet('<div class="pad" style="text-align:center;padding-top:18px">' +
    '<div style="margin-bottom:8px">' + star + '</div>' +
    '<b style="font-size:1.18rem">欢迎使用微光同行护理台 ' + esc(APP_VERSION) + '</b>' +
    '<div class="tiny" style="color:var(--primary);font-weight:700;margin-top:4px">✦ 胶友互助 · 微光同行（病友群公益共创）</div>' +
    '<p class="small muted" style="margin:10px 0 6px">专为胶质瘤病友家庭打造的<b>永久免费 · 无广告</b>全周期护理工具<br>规范治疗路线 · 血象用药闭环 · 20类症状分诊 · 一键复诊小抄</p>' +
    '<p class="tiny muted" style="margin:0 0 14px">🔒 所有数据仅保存在您的手机本地，绝不上传任何服务器<br>⚕️ 工具不构成医疗建议，一切诊疗请遵从主治医生意见</p>' +
    '<button class="btn block" style="margin-bottom:9px" data-act="welProfile">1️⃣ 先完善患者专病档案</button>' +
    '<button class="btn ghost block" style="margin-bottom:9px" data-act="welSample">🧪 载入 ' + esc(APP_VERSION) + ' 示例数据看看</button>' +
    '<button class="btn plain block" data-act="welStart">直接开始使用</button></div>');
}
Actions.welProfile = () => { S.initialized = true; save(); closeModal(); setTimeout(() => Actions.profileEdit(), 220); };
Actions.welSample = () => {
  const sd = sampleData();
  ['phases', 'labs', 'meds', 'medLogs', 'symptoms', 'timeline', 'costs', 'memos', 'dates'].forEach(k => { S[k] = sd[k]; });
  S.patient = sd.patient;
  S.treatments = sd.treatments;
  S.memory = sd.memory;
  S.settings = S.settings || {};
  S.settings.isSample = true;
  S.initialized = true;
  save(); closeModal(); render(); toast('示例数据已载入，体验后可一键清空');
};
Actions.welStart = () => { S.initialized = true; save(); closeModal(); toast('开始使用吧！建议先完善患者档案'); };
document.addEventListener('DOMContentLoaded', boot);
window.addEventListener('beforeunload', () => { if (S) saveNow(); });
document.addEventListener('DOMContentLoaded', () => {
  if (!$('#lb-ov')) {
    const ov = document.createElement('div');
    ov.id = 'lb-ov';
    document.body.appendChild(ov);
  }
});
