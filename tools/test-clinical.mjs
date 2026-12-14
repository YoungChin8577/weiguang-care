// V2.0 核心逻辑与临床规则回归测试（直接加载源码到 VM，测试即实现）
import fs from 'fs';
import vm from 'vm';
import assert from 'assert/strict';

const ctx = {
  console, Date, Math, Object, Array, String, Number, RegExp, JSON, Promise, Set, Map,
  isFinite, parseFloat, parseInt, setTimeout, clearTimeout, setInterval, clearInterval,
  assert
};
vm.createContext(ctx);
for (const f of ['js/core.js', 'js/native.js', 'js/brand.js', 'js/clinical.js', 'js/lab-parser.js', 'js/data-guides.js', 'js/data-presets.js', 'js/modules/meds.js']) {
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
}

/* 通过 evalEnv 读取脚本词法作用域里的 const/let 函数与状态 S */
const api = vm.runInContext(`({
  setS: v => { S = v; },
  getS: () => S,
  defaultState, migrateV1ToV2, todayStr, addDays, addMonthsClamped,
  parseLabText, fixDecimal, tmzGuidance, chmoResponseHtml, analyzeLab,
  activeHealthAlerts, analyzeSymptom, medInteractionAlerts, estimateStockDays,
  computeClinicalWindows, scoreMriDiff, matchPersonalTaboos, TABOO_QUERY_DB, CARE_PACKS,
  isNativeApp, buildMedNotificationPlan, buildDateNotificationPlan, BRAND_META, brandPrintHeader
})`, ctx);

let passed = 0, failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ✓', name);
  } catch (e) {
    failed++;
    console.error('  ✗ FAIL:', name, '\n   ', e.stack || e.message);
    process.exitCode = 1;
  }
}

console.log('== 1. 日期月步进钳制 addMonthsClamped ==');
test('2026-01-31 + 1月 = 2026-02-28 (非03-03)', () => {
  assert.equal(api.addMonthsClamped('2026-01-31', 1), '2026-02-28');
});
test('2024-01-31 + 1月 = 2024-02-29 (闰年)', () => {
  assert.equal(api.addMonthsClamped('2024-01-31', 1), '2024-02-29');
});
test('2026-03-31 + 1月 = 2026-04-30', () => {
  assert.equal(api.addMonthsClamped('2026-03-31', 1), '2026-04-30');
});

console.log('== 2. 化验单解析防误判 (lab-parser.js) ==');
test('剔除 PDW/MPV/PCT，绝不把 PDW 15.2 当血小板', () => {
  const r = api.parseLabText('白细胞计数 4.2\n血小板分布宽度(PDW) 15.2 %\n平均血小板体积(MPV) 10.1 fL\n血小板压积(PCT) 0.19 %\n中性粒细胞# 2.1');
  assert.equal(r.items.PLT, undefined);
  assert.equal(r.items.WBC, 4.2);
  assert.equal(r.items.NEUT, 2.1);
});
test('英文缩写严格词边界：ALT 不串 PLT，CRP 不串 CREA，ANC/PLT/LYM 可识别', () => {
  const r = api.parseLabText('PLT 148 10^9/L\nALT 46 U/L\nCRP 7.2 mg/L\nCREA 72 umol/L\nANC 1.55 10^9/L\nLYM 1.4 10^9/L');
  assert.equal(r.items.PLT, 148);
  assert.equal(r.items.ALT, 46);
  assert.equal(r.items.CRP, 7.2);
  assert.equal(r.items.CREA, 72);
  assert.equal(r.items.NEUT, 1.55);
  assert.equal(r.items.LYM, 1.4);
});
test('fixDecimal 仅修复大于上限的值，不缩小小值', () => {
  assert.equal(api.fixDecimal('HGB', 1250), 125);
  assert.equal(api.fixDecimal('NEUT', 0.8), 0.8);
  assert.equal(api.fixDecimal('PLT', 8), 8);
});
test('离线复测 tools/ocr-test/texts-new.txt (EASY & HARD 16/16)', () => {
  const txt = fs.readFileSync('tools/ocr-test/texts-new.txt', 'utf8');
  const [easyPart, hardPart] = txt.split('\nHARD:\n');
  const TRUTH = { WBC: 3.2, NEUT: 1.4, NEUT_PCT: 45.2, LYM: 1.3, RBC: 4.0, HGB: 112, PLT: 118, ALT: 66, AST: 58, GLU: 5.6, K: 3.8, CREA: 78, TEMP: 36.8, BP_SYS: 132, BP_DIA: 86, WT: 65.5 };
  for (const [label, part] of [['EASY', easyPart], ['HARD', hardPart]]) {
    const r = api.parseLabText(part);
    const items = { ...r.items };
    if (r.bp) { items.BP_SYS = r.bp.sys; items.BP_DIA = r.bp.dia; }
    for (const [k, v] of Object.entries(TRUTH)) {
      assert.ok(items[k] != null && Math.abs(items[k] - v) <= Math.max(0.06, Math.abs(v) * 0.01), `${label} ${k}: got ${items[k]}, expect ${v}`);
    }
  }
});

console.log('== 3. 临床规则与三向联动 (clinical.js) ==');
test('TMZ 口径统一：ANC=1.5 && PLT=100 达标，ANC=1.49 提示未达全量', () => {
  assert.equal(api.tmzGuidance({ NEUT: 1.5, PLT: 100 }).level, 'ok');
  assert.equal(api.tmzGuidance({ NEUT: 1.49, PLT: 120 }).level, 'warn');
  assert.equal(api.tmzGuidance({ NEUT: 0.9, PLT: 120 }).level, 'danger');
});
test('CHMO_RESPONSE：无 NEUT 有 WBC 时给白细胞分层卡；有 NEUT 时互斥不重复', () => {
  const onlyWbc = api.chmoResponseHtml({ WBC: 2.5 });
  assert.ok(onlyWbc.includes('白细胞总计数偏低'));
  assert.ok(!onlyWbc.includes('中性粒细胞减少'));
  const withNeut = api.chmoResponseHtml({ WBC: 2.5, NEUT: 1.2 });
  assert.ok(withNeut.includes('中性粒细胞减少'));
  assert.ok(!withNeut.includes('白细胞总计数偏低'));
});
test('孤立舒张压高 (>=90) 不漏报 + 肝功 ALT/AST 互斥仅报 1 条', () => {
  const a1 = api.analyzeLab({ date: '2026-12-10', items: { BP_DIA: 96, ALT: 92, AST: 95 } });
  assert.ok(a1.alerts.some(x => x.title.includes('血压偏高')));
  const liverAlerts = a1.alerts.filter(x => x.title.includes('转氨酶'));
  assert.equal(liverAlerts.length, 1);
});
test('逐项独立趋势比较：中间隔了体征记录仍可检出 PLT >25% 下降', () => {
  const st = api.defaultState();
  const l1 = { id: 'l1', date: '2026-12-01', time: '09:00', items: { PLT: 200 } };
  const l2 = { id: 'l2', date: '2026-12-05', time: '08:00', items: { TEMP: 36.7 } };
  const l3 = { id: 'l3', date: '2026-12-10', time: '09:00', items: { PLT: 120 } };
  st.labs = [l1, l2, l3];
  api.setS(st);
  const res = api.analyzeLab(l3);
  assert.ok(res.alerts.some(x => x.title.includes('下降超25%')));
});
test('首页活跃预警：新正常值覆盖旧异常 + 发烧症状与近14天粒缺联动', () => {
  const t = api.todayStr();
  const d1 = api.addDays(t, -5);
  const d2 = api.addDays(t, -1);
  const st = api.defaultState();
  st.labs = [
    { id: 'a', date: d1, time: '09:00', items: { NEUT: 0.7 } },
    { id: 'b', date: d2, time: '09:00', items: { NEUT: 2.2 } }
  ];
  api.setS(st);
  let ha = api.activeHealthAlerts();
  assert.equal(ha.alerts.filter(x => x.title.includes('粒细胞')).length, 0);

  st.labs[1].items.NEUT = 0.8;
  st.symptoms = [{ id: 's1', type: 'fever', date: t, resolved: false, data: { temp: '38.6' } }];
  ha = api.activeHealthAlerts();
  assert.ok(ha.alerts[0].title.includes('急症警报') && ha.alerts[0].level === 'danger');
});
test('症状三向联动 & 药物交互警示', () => {
  const t = api.todayStr();
  const st = api.defaultState();
  st.patient.surgeryDate = api.addDays(t, -120);
  st.patient.profile.whoGrade = '4';
  st.labs = [{ id: 'p', date: api.addDays(t, -2), time: '09:00', items: { PLT: 60 } }];
  st.meds = [
    { id: 'm1', name: '卡马西平片', active: true },
    { id: 'm2', name: '奥美拉唑肠溶片', active: true },
    { id: 'm3', name: '地塞米松片', active: true }
  ];
  api.setS(st);
  const symRes = api.analyzeSymptom({ id: 'e1', type: 'epilepsy', date: t, data: { duration: '6' } });
  assert.ok(symRes.alerts.some(a => a.title.includes('5 分钟')));
  assert.ok(symRes.alerts.some(a => a.title.includes('术后远期')));
  const fallRes = api.analyzeSymptom({ id: 'f1', type: 'fall', date: t, data: { head: true } });
  assert.ok(fallRes.alerts.some(a => a.title.includes('血小板偏低')));
  const inter = api.medInteractionAlerts();
  assert.ok(inter.some(a => a.title.includes('抗癫痫药药物交互')));
  assert.ok(inter.some(a => a.title.includes('PPI')));
});

console.log('== 4. 药品周期余量与小数剂量 (meds.js) ==');
test('5+23 周期药计入休药期：15粒每日3粒应撑28天而非5天', () => {
  const t = api.todayStr();
  const m = { id: 'tmz', name: '替莫唑胺', freq: 1, perDose: 3, cycle: { mode: '5-23', on: 5, off: 23, start: t }, stock: { qty: 15, mode: 'auto', days: 5 } };
  assert.equal(api.estimateStockDays(m, t), 28);
});
test('0.5片小数剂量余量推算：5片每日0.5片 = 10天', () => {
  const t = api.todayStr();
  const m = { id: 'dex', name: '地塞米松', freq: 1, perDose: 0.5, cycle: null, stock: { qty: 5, mode: 'auto', days: 5 } };
  assert.equal(api.estimateStockDays(m, t), 10);
});

console.log('== 5. V1->V2 无损迁移 (migrateV1ToV2) ==');
test('兼容迁移 V1 状态：解析分子文本、回填 createdAt、清理假文件占位符', () => {
  const v1 = {
    version: 1,
    createdAt: Date.now() - 864e5 * 10,
    patient: { name: '测试患友', diagnosis: '右颞叶胶母（WHO IV级）', molecular: 'IDH野生型，MGMT甲基化阳性' },
    meds: [{ id: 'm1', name: '左乙拉西坦', active: true }],
    medLogs: [{ id: 'l1', medId: 'm1', date: '2026-10-01', time: '08:00', status: 'taken' }],
    labs: [{ id: 'lb1', date: '2026-10-05', items: { WBC: 4.5 }, images: ['[文件已省略]', 'data:image/png;base64,AAA'] }]
  };
  const v2 = api.migrateV1ToV2(v1);
  assert.equal(v2.version, 2);
  assert.equal(v2.patient.profile.whoGrade, '4');
  assert.equal(v2.patient.profile.subtype, 'gbm');
  assert.equal(v2.patient.profile.idh, 'wildtype');
  assert.equal(v2.patient.profile.mgmt, 'methylated');
  assert.equal(v2.meds[0].createdAt, '2026-10-01');
  assert.deepEqual(v2.labs[0].images, ['data:image/png;base64,AAA']);
  assert.ok(v2.treatments && v2.treatments.rt && Array.isArray(v2.treatments.ttf.logs));
  assert.ok(v2.pathwayChecks && typeof v2.pathwayChecks === 'object');
  assert.ok(v2.careChecks && typeof v2.careChecks === 'object');
});

console.log('== 6. V2.1 知识与导航引擎 ==');
test('computeClinicalWindows：术后基线/放疗窗/假进展/坏死/TMZ谷底/定期复查全覆盖', () => {
  const t = api.todayStr();
  // A) 术后第5天未标72h基线 + 第25天未启动放疗 + 黄金康复
  const s1 = api.defaultState();
  s1.patient.surgeryDate = api.addDays(t, -5);
  s1.patient.profile.subtype = 'gbm';
  let w1 = api.computeClinicalWindows(s1, t);
  assert.ok(w1.some(w => w.id === 'postop_baseline_mri' && w.level === 'danger'));
  assert.ok(w1.some(w => w.id === 'golden_rehab' && w.kbTab === 'care'));

  s1.patient.surgeryDate = api.addDays(t, -25);
  w1 = api.computeClinicalWindows(s1, t);
  assert.ok(w1.some(w => w.id === 'rt_start_window' && w.level === 'warn'));

  // B) 放疗后50天（6-12周假性进展窗，MGMT甲基化提示90%）
  s1.treatments.rt = { enabled: true, endDate: api.addDays(t, -50), totalFractions: 30, doneFractions: 30 };
  s1.patient.profile.mgmt = 'methylated';
  w1 = api.computeClinicalWindows(s1, t);
  assert.ok(w1.some(w => w.id === 'pseudo_window' && w.detail.includes('90%')));

  // C) 放疗后240天（6-24月放射性坏死窗）
  s1.treatments.rt.endDate = api.addDays(t, -240);
  w1 = api.computeClinicalWindows(s1, t);
  assert.ok(w1.some(w => w.id === 'rn_window'));

  // D) 替莫唑胺5+23第15天且无7天内血常规 -> warn；补入今日血常规后解除
  s1.meds = [{ id: 'm_tmz', name: '替莫唑胺', active: true, cycle: { mode: '5-23', on: 5, off: 23, start: api.addDays(t, -14) } }];
  w1 = api.computeClinicalWindows(s1, t);
  assert.ok(w1.some(w => w.id === 'tmz_nadir_m_tmz'));
  s1.labs = [{ id: 'lb_now', date: t, items: { NEUT: 2.0, PLT: 160 } }];
  w1 = api.computeClinicalWindows(s1, t);
  assert.equal(w1.some(w => w.id === 'tmz_nadir_m_tmz'), false);

  // E) GBM 距离上次MRI 100天 -> 复查提醒
  s1.timeline = [{ id: 'tl_m', type: '影像(MRI/CT)', date: api.addDays(t, -100), title: '复查MRI' }];
  w1 = api.computeClinicalWindows(s1, t);
  assert.ok(w1.some(w => w.id === 'mri_followup_due'));
});

test('scoreMriDiff：假性进展 / 放射性坏死 / 真复发三大鉴别方向（无诊断百分比）', () => {
  const r1 = api.scoreMriDiff('rt_6_12w', ['enhance_up', 'mgmt_pos', 'rcbv_low', 'adc_high']);
  assert.equal(r1.candidates[0].id, 'pseudo');
  assert.equal(r1.candidates[0].tier, '重点核对方向');
  assert.ok(!JSON.stringify(r1).includes('%'));

  const r2 = api.scoreMriDiff('rt_6_24m', ['cheese_bubble', 'rcbv_low']);
  assert.equal(r2.candidates[0].id, 'rn');

  const r3 = api.scoreMriDiff('rt_3_6m', ['rcbv_high', 'adc_low', 'corpus_callosum']);
  assert.equal(r3.candidates[0].id, 'recur');
});

test('matchPersonalTaboos & 词库/护理包结构完整性', () => {
  assert.ok(api.TABOO_QUERY_DB.length >= 36, '期望≥36条禁忌词条');
  assert.equal(api.CARE_PACKS.length, 6, '期望6大可打卡康复包');
  const ids = new Set(api.TABOO_QUERY_DB.map(x => x.id));
  assert.equal(ids.size, api.TABOO_QUERY_DB.length);

  const st = api.defaultState();
  const t = api.todayStr();
  st.meds = [{ id: 'm1', name: '替莫唑胺胶囊', active: true }];
  st.labs = [{ id: 'l1', date: t, items: { PLT: 68, NEUT: 1.1 } }];
  const hits = api.matchPersonalTaboos(st, api.TABOO_QUERY_DB);
  const hitIds = hits.map(h => h.item.id);
  assert.ok(hitIds.includes('tb_grapefruit'));
  assert.ok(hitIds.includes('tb_probiotics'));
  assert.ok(hitIds.includes('tb_nsaid'));
  assert.ok(hitIds.includes('tb_fishoil'));
});

console.log('== 7. Android 原生提醒排程与公益品牌模块 (native.js / brand.js) ==');
test('buildMedNotificationPlan：默认35天跨5+23完整周期并精准命中第2周期首日、绝不泄露姓名', () => {
  assert.equal(api.isNativeApp(), false);
  const st = api.defaultState();
  st.patient.name = '陈建国';
  api.setS(st);
  const t = api.todayStr();
  const meds = [
    { id: 'm_daily', name: '左乙拉西坦片', dose: '每次1片', purpose: '预防癫痫', active: true, times: ['08:00', '20:00'], cycle: null },
    { id: 'm_tmz', name: '替莫唑胺胶囊', dose: '每次3粒', purpose: '辅助化疗', active: true, times: ['21:00'], cycle: { mode: '5-23', on: 5, off: 23, start: t } },
    { id: 'm_off', name: '停用测试药', dose: '1片', active: false, times: ['12:00'], cycle: null }
  ];
  const plan14 = api.buildMedNotificationPlan(meds, t, 14, '07:00');
  assert.equal(plan14.filter(x => x.medId === 'm_daily').length, 2);
  assert.equal(plan14.filter(x => x.medId === 'm_tmz').length, 5);
  assert.equal(plan14.filter(x => x.medId === 'm_off').length, 0);

  const plan35 = api.buildMedNotificationPlan(meds, t, undefined, '07:00');
  const tmz35 = plan35.filter(x => x.medId === 'm_tmz');
  assert.equal(tmz35.length, 10);
  assert.equal(tmz35[5].date, api.addDays(t, 28));
  const ids = new Set(plan35.map(x => x.id));
  assert.equal(ids.size, plan35.length);
  assert.ok(plan35.every(x => x.id >= 100000 && !x.title.includes('陈建国') && !x.body.includes('陈建国')));
});

test('buildDateNotificationPlan：重要复查节点35天前夕/当天提醒且患者姓名脱敏', () => {
  const st = api.defaultState();
  st.patient.name = '陈建国';
  api.setS(st);
  const t = '2026-12-14';
  const dates = [
    { id: 'd1', title: '陈建国增强MRI复查', date: '2026-12-20', repeat: 'none', note: '陈建国带术后72h光盘' },
    { id: 'd2', title: '远期节点', date: '2027-03-01', repeat: 'none', note: '' }
  ];
  const dplan = api.buildDateNotificationPlan(dates, t, 35, '08:00');
  assert.equal(dplan.length, 2);
  assert.ok(dplan.every(x => x.id >= 1000000000 && !x.title.includes('陈建国') && !x.body.includes('陈建国')));
});

test('BRAND_META 与打印品牌眉标完整性', () => {
  assert.equal(api.BRAND_META.wxName, '胶友互助');
  assert.equal(api.BRAND_META.xhsName, '只道寻常');
  assert.equal(api.BRAND_META.xhsId, '95648923769');
  const hdr = api.brandPrintHeader('复诊小抄');
  assert.ok(hdr.includes('胶友互助') && hdr.includes('微光同行') && hdr.includes('复诊小抄'));
});

if (failed > 0) {
  console.error(`\n失败 ${failed} 项 / 通过 ${passed} 项`);
  process.exit(1);
}
console.log(`\n全部单元测试通过 (${passed}/${passed} 项) ✓`);
