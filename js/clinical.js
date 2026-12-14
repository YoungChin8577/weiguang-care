'use strict';
/* ============ 临床规则真源：参考范围 / 替莫唑胺阈值 / 骨髓抑制与肝损分级 / 三向红旗联动 ============ */

const DISCLAIMER = '以上提示依据公开胶质瘤指南、药品说明书与照护共识自动生成，仅供照护参考，不能替代医生诊断；任何用药或方案调整请务必遵从主治医生意见。';

const REF = {
  WBC:      { name: '白细胞',       unit: '×10⁹/L', lo: 3.5,  hi: 9.5 },
  NEUT:     { name: '中性粒细胞#',  unit: '×10⁹/L', lo: 1.8,  hi: 6.3 },
  NEUT_PCT: { name: '中性粒细胞%',  unit: '%',      lo: 40,   hi: 75 },
  LYM:      { name: '淋巴细胞#',    unit: '×10⁹/L', lo: 1.1,  hi: 3.2 },
  RBC:      { name: '红细胞',       unit: '×10¹²/L',lo: 3.5,  hi: 5.8 },
  HGB:      { name: '血红蛋白',     unit: 'g/L',    lo: 115,  hi: 175 },
  HCT:      { name: '红细胞压积',   unit: '%',      lo: 35,   hi: 50 },
  PLT:      { name: '血小板',       unit: '×10⁹/L', lo: 125,  hi: 350 },
  ALT:      { name: '谷丙转氨酶',   unit: 'U/L',    lo: 7,    hi: 50 },
  AST:      { name: '谷草转氨酶',   unit: 'U/L',    lo: 13,   hi: 40 },
  TBIL:     { name: '总胆红素',     unit: 'µmol/L', lo: 3.4,  hi: 20.5 },
  ALB:      { name: '白蛋白',       unit: 'g/L',    lo: 40,   hi: 55 },
  CREA:     { name: '肌酐',         unit: 'µmol/L', lo: 41,   hi: 111 },
  BUN:      { name: '尿素氮',       unit: 'mmol/L', lo: 2.9,  hi: 8.2 },
  GLU:      { name: '空腹血糖',     unit: 'mmol/L', lo: 3.9,  hi: 6.1 },
  K:        { name: '血钾',         unit: 'mmol/L', lo: 3.5,  hi: 5.3 },
  NA:       { name: '血钠',         unit: 'mmol/L', lo: 137,  hi: 147 },
  CA:       { name: '血钙',         unit: 'mmol/L', lo: 2.11, hi: 2.52 },
  CRP:      { name: 'C反应蛋白',    unit: 'mg/L',   lo: 0,    hi: 10 },
  TEMP:     { name: '体温',         unit: '℃',      lo: 35.5, hi: 37.2 },
  HR:       { name: '心率',         unit: '次/分',  lo: 60,   hi: 100 },
  BP_SYS:   { name: '收缩压',       unit: 'mmHg',   lo: 90,   hi: 139 },
  BP_DIA:   { name: '舒张压',       unit: 'mmHg',   lo: 60,   hi: 89 },
  SPO2:     { name: '血氧饱和度',   unit: '%',      lo: 95,   hi: 100 },
  WT:       { name: '体重',         unit: 'kg',     lo: 0,    hi: 500, noRefBand: true }
};

/* 关键项目分级覆盖（避免机械按参考下限就标红） */
const LVL_OVERRIDE = {
  HGB: n => n < 70 ? 'danger' : n < 90 ? 'warn' : n < 115 ? 'info' : null,
  PLT: n => n < 50 ? 'danger' : n < 100 ? 'warn' : n < 125 ? 'info' : null,
  NEUT: n => n < 1.0 ? 'danger' : n < 1.5 ? 'warn' : n < 1.8 ? 'info' : null,
  WBC: n => n < 2.0 ? 'danger' : n < 3.5 ? 'warn' : n > 15 ? 'warn' : null,
  ALT: n => n >= 120 ? 'danger' : n >= 80 ? 'warn' : n > 50 ? 'info' : null,
  AST: n => n >= 120 ? 'danger' : n >= 80 ? 'warn' : n > 40 ? 'info' : null,
  TEMP: n => n >= 38 ? 'danger' : n >= 37.3 ? 'warn' : n < 35.5 ? 'danger' : null,
  K: n => n < 3.0 ? 'danger' : n < 3.5 ? 'warn' : n > 6.0 ? 'danger' : n > 5.3 ? 'warn' : null,
  NA: n => n < 125 ? 'danger' : n < 130 ? 'warn' : n < 137 ? 'info' : n > 150 ? 'warn' : null,
  GLU: n => n < 3.0 ? 'danger' : n < 3.9 ? 'warn' : n > 16.7 ? 'danger' : n > 7 ? 'warn' : null,
  BP_SYS: n => n >= 180 ? 'danger' : n >= 140 ? 'warn' : n < 90 ? 'warn' : null,
  BP_DIA: n => n >= 110 ? 'danger' : n >= 90 ? 'warn' : n < 60 ? 'warn' : null,
  SPO2: n => n < 90 ? 'danger' : n < 95 ? 'warn' : null,
  ALB: n => n < 30 ? 'danger' : n < 35 ? 'warn' : n < 40 ? 'info' : null,
  HR: n => n < 50 ? 'warn' : n > 120 ? 'warn' : null,
  CREA: n => n > 200 ? 'danger' : n > 111 ? 'warn' : null,
  CRP: n => n > 50 ? 'warn' : n > 10 ? 'info' : null
};

/* 数值状态判定：返回 {dir, level, text, ref} 或 null */
function statusOf(key, v) {
  const r = REF[key];
  if (!r) return null;
  const n = parseFloat(v);
  if (!isFinite(n)) return null;
  if (r.noRefBand) return { dir: 'ok', level: 'ok', text: '', ref: '' };
  if (!isFinite(r.lo) || !isFinite(r.hi)) return null;
  let level = null, dir = 'ok';
  if (n < r.lo || n > r.hi) {
    dir = n < r.lo ? 'low' : 'high';
    const span = (r.hi - r.lo) || 1;
    const sev = (n < r.lo ? (r.lo - n) / span : (n - r.hi) / span);
    level = sev > 0.5 ? 'danger' : sev > 0.2 ? 'warn' : 'info';
  }
  if (LVL_OVERRIDE[key]) {
    const o = LVL_OVERRIDE[key](n);
    if (o) { level = o; if (dir === 'ok') dir = n > r.hi ? 'high' : 'low'; }
    else if (level && (key === 'HGB' || key === 'PLT' || key === 'NEUT' || key === 'ALT' || key === 'AST')) level = 'info';
  }
  if (dir === 'ok') return { dir: 'ok', level: 'ok', text: '', ref: r.lo + ' ~ ' + r.hi };
  return { dir, level: level || 'info', text: dir === 'low' ? '偏低↓' : '偏高↑', ref: r.lo + ' ~ ' + r.hi };
}

/* ---------- 互斥分组预警规则（每个生理维度只产出最高级别 1 条） ---------- */
const RULES = [
  /* 体温 */
  r => {
    if (r.TEMP == null) return null;
    if (r.TEMP >= 38 && r.NEUT != null && r.NEUT < 1.0) return { level: 'danger', title: '🚨 急症警报：发热 + 粒细胞低下', advice: '体温≥38℃且中性粒细胞<1.0，高度警惕"发热性中性粒细胞减少"，属化疗期急症。请立即前往急诊，告知医生正在化疗并出示血检报告。' };
    if (r.TEMP >= 38.5) return { level: 'danger', title: '高热（≥38.5℃）', advice: '物理降温、适量温水，尽快就医查血常规与感染源；化疗期间请直接联系主管医生或急诊。勿自行服用布洛芬/阿司匹林（影响血小板）。' };
    if (r.TEMP >= 38) return { level: 'warn', title: '发热（38.0~38.4℃）', advice: '记录体温变化并多喝水；若正在化疗，建议立即联系主管医生并复查血常规。' };
    if (r.TEMP >= 37.3) return { level: 'info', title: '低热（37.3~37.9℃）', advice: '多休息多喝水，4小时复测；持续超24小时或伴寒战请就医。' };
    if (r.TEMP < 35.5) return { level: 'danger', title: '体温过低（<35.5℃）', advice: '注意保暖，1小时后复测；持续偏低或伴精神萎靡请立即就医。' };
    return null;
  },
  /* 中性粒细胞（与白细胞分维度，两者各自互斥） */
  r => {
    if (r.NEUT == null) return null;
    if (r.NEUT < 0.5) return { level: 'danger', title: '粒细胞严重缺乏（ANC <0.5）', advice: '感染风险极高：立即联系医生或急诊；全程戴口罩、做好口腔肛周清洁、食物彻底做熟。通常需住院升白与抗感染并暂停化疗。' };
    if (r.NEUT < 1.0) return { level: 'danger', title: '中性粒细胞显著低下（ANC 0.5~1.0）', advice: '依据替莫唑胺说明书，通常需暂停本周期化疗并行升白评估；3~5天复查血常规，严格防感染，发热≥38℃直接急诊。' };
    if (r.NEUT < 1.5) return { level: 'warn', title: '中性粒细胞偏低（ANC 1.0~1.5）', advice: '未达替莫唑胺常规全量参考标准（ANC≥1.5）；请将报告带给主治医生决定是否暂缓或调整下周期方案，切勿自行改量。' };
    return null;
  },
  /* 白细胞总计数 */
  r => {
    if (r.WBC == null) return null;
    if (r.WBC < 2.0) return { level: 'danger', title: '白细胞明显低下（WBC <2.0）', advice: '提示明显骨髓抑制，请尽快联系主管医生结合中性粒细胞评估升白与化疗安排；严格防感染，监测体温。' };
    if (r.WBC < 3.0) return { level: 'warn', title: '白细胞偏低（WBC 2.0~3.0）', advice: '注意防感染、避免生冷食物与活菌益生菌；按医嘱复查血常规。' };
    if (r.WBC < 3.5) return { level: 'info', title: '白细胞轻度偏低（WBC 3.0~3.5）', advice: '注意休息与高蛋白饮食，周期中期复查关注变化。' };
    if (r.WBC > 15) return { level: 'warn', title: '白细胞明显升高（>15）', advice: '可见于激素（地塞米松）影响或感染反应；若伴发热、咳嗽或伤口红肿，请咨询医生排查感染。' };
    return null;
  },
  /* 血小板 */
  r => {
    if (r.PLT == null) return null;
    if (r.PLT < 20) return { level: 'danger', title: '血小板极低（PLT <20）', advice: '自发出血风险极高，立即就医评估输注血小板！绝对避免磕碰、用力擤鼻与用力排便，观察牙龈出血、瘀斑、黑便或剧烈头痛。' };
    if (r.PLT < 50) return { level: 'danger', title: '血小板过低（PLT 20~50）', advice: '出血风险高，通常需暂停化疗并联系医生评估升板或输注；用软毛牙刷，防跌倒磕碰。' };
    if (r.PLT < 75) return { level: 'warn', title: '血小板明显偏低（PLT 50~75）', advice: '通常需暂缓化疗待恢复，尽快联系医生；防跌倒磕碰与便秘用力，5~7天复查。' };
    if (r.PLT < 100) return { level: 'warn', title: '血小板偏低（PLT 75~100）', advice: '未达替莫唑胺常规全量参考标准（PLT≥100）；复查并由主治医生决定下周期安排。' };
    return null;
  },
  /* 血红蛋白 */
  r => {
    if (r.HGB == null) return null;
    if (r.HGB < 70) return { level: 'danger', title: '重度贫血（HGB <70）', advice: '尽快就医评估输血；卧床休息为主，起立动作放慢防晕厥，留意心慌气短。' };
    if (r.HGB < 90) return { level: 'warn', title: '中度贫血（HGB 70~90）', advice: '起立慢行（三个30秒），加强高蛋白及富铁饮食；1~2周内就诊评估是否需要EPO等支持。' };
    if (r.HGB < 115) return { level: 'info', title: '轻度贫血（HGB 90~115）', advice: '保证每餐足量优质蛋白（蛋/瘦肉/鱼虾），2周后复查。' };
    return null;
  },
  /* 肝功能（ALT/AST 互斥取最高值，并附总胆红素） */
  r => {
    if (r.ALT == null && r.AST == null && r.TBIL == null) return null;
    const mx = Math.max(r.ALT != null ? r.ALT : 0, r.AST != null ? r.AST : 0);
    const tb = r.TBIL != null && r.TBIL > 20.5;
    if (mx >= 120) return { level: 'danger', title: '转氨酶明显升高（≥120 U/L）', advice: '提示明显肝损，通常需暂停化疗并请医生评估保肝治疗；立即停用不明保健品/草药' + (tb ? '（合并总胆红素偏高，请尽快就诊）' : '。') };
    if (mx >= 80) return { level: 'warn', title: '转氨酶中度升高（80~119 U/L）', advice: '注意休息、清淡饮食并停保健品，1~2周内复查肝功能并告知医生' + (tb ? '（伴胆红素偏高）' : '。') };
    if ((r.ALT != null && r.ALT > 50) || (r.AST != null && r.AST > 40)) return { level: 'info', title: '转氨酶轻度升高', advice: '清淡饮食、避免熬夜油腻，2周内复查肝功能。' };
    if (tb) return { level: 'info', title: '总胆红素偏高（>20.5 µmol/L）', advice: '复查时请一并给医生查看肝功全项。' };
    return null;
  },
  /* 白蛋白 */
  r => {
    if (r.ALB == null) return null;
    if (r.ALB < 30) return { level: 'danger', title: '低白蛋白血症（ALB <30 g/L）', advice: '易出现水肿、乏力与伤口愈合慢，请尽快咨询医生/临床营养科，加强高蛋白与特医营养支持。' };
    if (r.ALB < 35) return { level: 'warn', title: '白蛋白偏低（30~35 g/L）', advice: '加强优质蛋白摄入（每日鸡蛋+奶+鱼禽肉，必要时蛋白粉），少食多餐。' };
    return null;
  },
  /* 肾功能 */
  r => {
    if (r.CREA == null) return null;
    if (r.CREA > 200) return { level: 'danger', title: '肌酐明显升高（>200 µmol/L）', advice: '提示肾功能受影响，请尽快就诊评估，避免伤肾药物（如布洛芬等止痛药）。' };
    if (r.CREA > 111) return { level: 'warn', title: '肌酐偏高（>111 µmol/L）', advice: '无水肿禁忌时注意足量饮水，避免自行服用非甾体止痛药，1~2周复查肾功。' };
    return null;
  },
  /* 电解质 K / NA */
  r => {
    if (r.K == null) return null;
    if (r.K < 3.0) return { level: 'danger', title: '低钾血症（K <3.0）', advice: '可引发明显乏力或心律失常，尽快就医补钾，就医前避免剧烈活动。' };
    if (r.K < 3.5) return { level: 'warn', title: '血钾偏低（3.0~3.5）', advice: '激素/呕吐腹泻易致低钾：适量摄入香蕉、橙子、土豆等，1周复查电解质并咨询医生是否口服补钾。' };
    if (r.K > 6.0) return { level: 'danger', title: '高钾血症（K >6.0）', advice: '可诱发严重心律失常，请立即就医！' };
    if (r.K > 5.3) return { level: 'warn', title: '血钾偏高（>5.3）', advice: '复查确认，暂避免高钾补剂，就诊咨询医生。' };
    return null;
  },
  r => {
    if (r.NA == null) return null;
    if (r.NA < 125) return { level: 'danger', title: '重度低钠血症（Na <125）', advice: '脑瘤/术后常见低钠，严重可致意识模糊或抽搐，请立即就医纠正（切勿自行猛喝白水或急剧补钠）。' };
    if (r.NA < 130) return { level: 'warn', title: '血钠偏低（125~130）', advice: '脑瘤患者常见低钠（与脑部病变/抗利尿激素异常有关），伴恶心、乏力、嗜睡时及时就诊，勿盲目大量饮水。' };
    return null;
  },
  /* 血糖 */
  r => {
    if (r.GLU == null) return null;
    if (r.GLU > 16.7) return { level: 'danger', title: '血糖过高（>16.7 mmol/L）', advice: '地塞米松等激素常致明显高血糖；尽快联系医生评估降糖，警惕酮症酸中毒。' };
    if (r.GLU >= 7) return { level: 'warn', title: '血糖偏高（7.0~16.7）', advice: '激素期间常见；控制甜食与精制主食，监测餐前餐后血糖并复诊反馈。' };
    if (r.GLU < 3.0) return { level: 'danger', title: '低血糖（<3.0 mmol/L）', advice: '若清醒立即吃糖块或喝糖水，坐卧休息15分钟复测；意识不清勿喂食并拨打120。' };
    if (r.GLU < 3.9) return { level: 'warn', title: '血糖偏低（3.0~3.9）', advice: '及时加餐（饼干/水果），随身备糖果避免空腹外出。' };
    return null;
  },
  /* 血压（收缩压与舒张压独立兼容，孤立舒张压高不漏报） */
  r => {
    if (r.BP_SYS == null && r.BP_DIA == null) return null;
    const s = r.BP_SYS, d = r.BP_DIA;
    if ((s != null && s >= 180) || (d != null && d >= 110)) return { level: 'danger', title: '血压显著升高（≥180 或 ≥110）', advice: '静坐休息5分钟复测；若仍很高或伴头痛、胸闷、视物模糊，请立即就医。' };
    if ((s != null && s >= 140) || (d != null && d >= 90)) return { level: 'warn', title: '血压偏高（≥140/90）', advice: '激素（地塞米松）期常见血压升高；每日固定时间测量记录，就诊时给医生查看。' };
    if ((s != null && s < 90) || (d != null && d < 60)) return { level: 'warn', title: '血压偏低', advice: '警惕头晕跌倒，起身执行"三个30秒"；伴乏力出冷汗请及时就诊。' };
    return null;
  },
  /* 血氧 */
  r => {
    if (r.SPO2 == null) return null;
    if (r.SPO2 < 90) return { level: 'danger', title: '血氧过低（<90%）', advice: '保持端坐或侧卧气道通畅，立即就医或呼叫120！' };
    if (r.SPO2 < 95) return { level: 'warn', title: '血氧偏低（90%~94%）', advice: '暖手后静息5分钟复测；若仍<95%或伴气促胸闷，请及时就医。' };
    return null;
  },
  /* CRP */
  r => {
    if (r.CRP == null) return null;
    if (r.CRP > 50) return { level: 'warn', title: 'C反应蛋白明显升高（>50）', advice: '提示较明显炎症或感染，请结合体温、伤口与症状尽快联系医生。' };
    if (r.CRP > 10) return { level: 'info', title: 'C反应蛋白轻度升高（>10）', advice: '提示可能有轻微炎症反应，结合体温与临床表现随访复查。' };
    return null;
  }
];

/* 替莫唑胺血象参考（全系统唯一口径：ANC ≥ 1.5 且 PLT ≥ 100 为常规全量参考门槛） */
function tmzGuidance(r) {
  if (r.NEUT == null && r.PLT == null) return null;
  const anc = r.NEUT == null ? 9 : r.NEUT, plt = r.PLT == null ? 999 : r.PLT;
  let cond, dose, level;
  if (anc < 1.0 || plt < 50) {
    level = 'danger';
    cond = '中性粒 <1.0 或 血小板 <50';
    dose = '本周期通常需暂停化疗：联系医生行升白/升板治疗，3~7天复查血常规后再由医生评估恢复。';
  } else if (anc < 1.5 || plt < 75) {
    level = 'warn';
    cond = '中性粒 1.0~1.49 或 血小板 50~74';
    dose = '未达常规全量标准（ANC≥1.5 且 PLT≥100）：通常需暂缓下周期或减量，请携报告由主治医生决定，切勿自行调整药量。';
  } else if (plt < 100) {
    level = 'warn';
    cond = '血小板 75~99（中性粒 ≥1.5）';
    dose = '血小板略低于100：下周期前建议复查确认，是否全量或减量25%请由主治医生确认。';
  } else {
    level = 'ok';
    cond = '中性粒 ≥1.5 且 血小板 ≥100';
    dose = '血象符合替莫唑胺常规继续参考区间（具体是否服药及剂量仍以主治医生医嘱为准）。';
  }
  return { cond, dose, level, note: '依据替莫唑胺说明书与STUPP方案常规参考阈值自动生成，仅供参考，以主治医生意见为准。' };
}

/* 查找在 rec 之前最近一条包含指定指标 key 的化验记录（不被中间纯体征记录截断） */
function latestLabWith(key, beforeRec, maxDays) {
  const list = (typeof S !== 'undefined' && S && Array.isArray(S.labs)) ? S.labs : [];
  const t0 = (maxDays && beforeRec && beforeRec.date && typeof addDays === 'function') ? addDays(beforeRec.date, -maxDays) : '';
  const refStamp = beforeRec ? ((beforeRec.date || '') + (beforeRec.time || '')) : '9999-99-99';
  return list
    .filter(x => {
      if (!x || !x.items || x.items[key] == null) return false;
      if (beforeRec && x.id === beforeRec.id) return false;
      const st = (x.date || '') + (x.time || '');
      if (beforeRec && st > refStamp) return false;
      if (t0 && (x.date || '') < t0) return false;
      return true;
    })
    .sort((a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || '')))[0] || null;
}

/* 综合分析一条检查记录 */
function analyzeLab(rec) {
  const r = (rec && rec.items) || {};
  const alerts = [];
  for (const fn of RULES) {
    try { const a = fn(r); if (a) alerts.push(a); } catch (_) { }
  }
  /* 跨记录联动：体温≥37.5℃且本次未测NEUT → 查过去14天最近一次中性粒 */
  if (r.TEMP != null && r.TEMP >= 37.5 && r.NEUT == null) {
    const recent = latestLabWith('NEUT', rec, 14);
    if (recent && recent.items.NEUT < 1.0) {
      alerts.unshift({
        level: 'danger',
        title: '🚨 急症警报：发热 + 近期粒细胞低下',
        advice: '本次体温≥37.5℃，且' + recent.date.slice(5) + '中性粒细胞仅 ' + recent.items.NEUT + '×10⁹/L。请按"发热性中性粒细胞减少"立即急诊，告知医生正在化疗！'
      });
    }
  }
  /* 趋势骤降提醒：逐项独立找上一次含该指标的记录（>25% 下降） */
  const trend = [];
  for (const k of ['NEUT', 'PLT', 'HGB']) {
    const cur = r[k];
    if (!isFinite(cur)) continue;
    const prev = latestLabWith(k, rec, 60);
    const old = prev && prev.items ? prev.items[k] : null;
    if (isFinite(old) && old > 0 && (old - cur) / old > 0.25) {
      trend.push(REF[k].name + ' ' + old + '→' + cur + '（' + prev.date.slice(5) + '）');
    }
  }
  if (trend.length) {
    alerts.push({
      level: 'info',
      title: '趋势提醒：较前次下降超25%',
      advice: trend.join('；') + '。化疗骨髓抑制谷底常在给药后1~3周，请按医嘱密切复查血常规。'
    });
  }
  return { alerts, tmz: tmzGuidance(r) };
}

/* ============ 化疗症状应对参考（骨髓抑制 · 肝损） ============ */
const CHMO_RESPONSE = [
  {
    id: 'neut', icon: '🩸', name: '中性粒细胞减少',
    applies: r => r.NEUT != null,
    val: r => r.NEUT,
    unit: '×10⁹/L',
    levels: [
      { when: v => v >= 1.5, grade: '达常规参考(≥1.5)', tag: 'ok' },
      { when: v => v >= 1.0, grade: '轻度减少(1.0~1.49)', tag: 'info', plan: { meds: '常见口服升白药方向：利可君、鲨肝醇、维生素B4（具体是否使用及用量遵医嘱）', care: '防感染：戴口罩、勤洗手、不吃生冷隔夜食物、忌活菌益生菌；每日监测体温', see: '暂无需急诊，周期中期（第7~21天内按医嘱）复查血常规，就诊确认下周期剂量' } },
      { when: v => v >= 0.5, grade: '中度减少(0.5~0.99)', tag: 'warn', plan: { meds: '常见处理方向：升白针（G-CSF，短效/长效），通常需暂停本周期化疗（遵医嘱）', care: '严格防感染：少去人群聚集处、注意口腔及肛周清洁、室内通风', see: '1~2天内联系主管医生安排升白治疗，3~5天复查血常规；体温≥38℃立即急诊' } },
      { when: v => v < 0.5, grade: '重度减少·粒细胞缺乏(<0.5)', tag: 'danger', plan: { meds: '通常需住院干预：升白针（G-CSF）+ 必要时抗感染治疗，暂停化疗（由医生决定）', care: '高危防护：全程佩戴口罩、食物彻底煮熟、每天测体温数次', see: '立即联系主治医生或前往急诊；一旦发热≥38℃属急症直接急诊' } }
    ]
  },
  {
    id: 'wbc', icon: '🩸', name: '白细胞总计数偏低',
    applies: r => r.NEUT == null && r.WBC != null,
    val: r => r.WBC,
    unit: '×10⁹/L',
    levels: [
      { when: v => v >= 3.5, grade: '正常', tag: 'ok' },
      { when: v => v >= 3.0, grade: '轻度偏低(3.0~3.49)', tag: 'info', plan: { meds: '可由医生评估是否口服升白辅助用药，下周期结合中性粒细胞绝对值判断', care: '防感染、保证蛋白质摄入、食物做熟', see: '按周期复查血常规（重点核对中性粒细胞绝对值）' } },
      { when: v => v >= 2.0, grade: '中度偏低(2.0~2.99)', tag: 'warn', plan: { meds: '常见干预方向：升白针（G-CSF）或口服升白药，必要时暂缓化疗（遵医嘱）', care: '戴口罩、忌生冷食物与活菌益生菌、每天监测体温', see: '1~2天内联系主管医生，3~5天复查血常规' } },
      { when: v => v < 2.0, grade: '明显偏低(<2.0)', tag: 'danger', plan: { meds: '通常需暂停化疗并尽快升白治疗，由主治医生评估', care: '严格防感染隔离，注意口腔清洁', see: '立即联系主治医生或急诊；发热≥38℃直接急诊' } }
    ]
  },
  {
    id: 'plt', icon: '🛡️', name: '血小板减少',
    applies: r => r.PLT != null,
    val: r => r.PLT,
    unit: '×10⁹/L',
    levels: [
      { when: v => v >= 100, grade: '达常规参考(≥100)', tag: 'ok' },
      { when: v => v >= 75, grade: '轻度减少(75~99)', tag: 'info', plan: { meds: '一般观察为主，或由医生评估口服升板药及下周期剂量', care: '改用软毛牙刷、避免磕碰跌倒、不抠鼻不过度用力排便', see: '1~2周按医嘱复查血常规' } },
      { when: v => v >= 50, grade: '中度减少(50~74)', tag: 'warn', plan: { meds: '常见促血小板药物方向：阿伐曲泊帕、海曲泊帕、TPO（特比澳）或白介素-11；一般暂缓化疗（遵医嘱）', care: '严防出血：观察皮肤瘀斑、牙龈出血、黑便；避免用力排便与剧烈活动', see: '尽快联系主治医生复查与调整方案' } },
      { when: v => v < 50, grade: '重度减少(<50)', tag: 'danger', plan: { meds: '通常需暂停化疗，由医生评估升板针剂或血小板输注（<20常需紧急输注）', care: '绝对防磕碰出血；禁用布洛芬/阿司匹林及抗凝活血补剂；突发剧烈头痛呕吐立即就医', see: '立即就医评估' } }
    ]
  },
  {
    id: 'hgb', icon: '❤️', name: '贫血（血红蛋白低）',
    applies: r => r.HGB != null,
    val: r => r.HGB,
    unit: 'g/L',
    levels: [
      { when: v => v >= 115, grade: '正常', tag: 'ok' },
      { when: v => v >= 90, grade: '轻度贫血(90~114)', tag: 'info', plan: { meds: '以营养支持为主：红肉、动物肝脏、深色蔬菜配维C；必要时遵医嘱生血辅助', care: '起身放慢（三个30秒）防体位性头晕', see: '2周后复查血常规' } },
      { when: v => v >= 70, grade: '中度贫血(70~89)', tag: 'warn', plan: { meds: '医生可能评估促红细胞生成素（EPO）及铁剂/叶酸/B12补充', care: '减少劳累、活动有人陪同、心慌时静坐', see: '1~2周内就诊复查' } },
      { when: v => v < 70, grade: '重度贫血(<70)', tag: 'danger', plan: { meds: '通常需就医评估输注红细胞，口服药仅作辅助', care: '卧床休息为主防跌倒；面色苍白加重、气促明显立即急诊', see: '尽快就医评估输血' } }
    ]
  },
  {
    id: 'liver', icon: '🫀', name: '肝功能损伤',
    applies: r => r.ALT != null || r.AST != null,
    val: r => Math.max(r.ALT || 0, r.AST || 0),
    unit: 'U/L（取ALT/AST较高值）',
    extra: r => (r.TBIL != null && r.TBIL > 20.5) ? '合并总胆红素 ' + r.TBIL + ' µmol/L 偏高：提示胆汁排泄/肝损加重，请一并告知医生。' : null,
    levels: [
      { when: v => v >= 120, grade: '明显肝损伤(≥120)', tag: 'danger', plan: { meds: '通常需暂停化疗并请医生评估保肝方案（如甘草酸制剂、还原型谷胱甘肽、多烯磷脂酰胆碱等）', care: '立即停用一切保健品与不明成分草药，绝对禁酒，清淡饮食', see: '尽快就诊复查肝功能全项，排查病毒/药物性肝损' } },
      { when: v => v >= 80, grade: '中度升高(80~119)', tag: 'warn', plan: { meds: '常见口服保肝药方向：多烯磷脂酰胆碱、甘草酸二铵、双环醇（遵医嘱选用）', care: '注意休息、清淡饮食、暂停非必要补剂', see: '1~2周复查肝功；持续升高请联系医生评估化疗方案' } },
      { when: (v, r) => (r.ALT != null && r.ALT > 50) || (r.AST != null && r.AST > 40), grade: '轻度升高', tag: 'info', plan: { meds: '可咨询医生是否需口服保肝药', care: '清淡饮食、避免熬夜与油腻食物', see: '2周内复查肝功' } },
      { when: () => true, grade: '正常', tag: 'ok' }
    ]
  }
];

function chmoResponseHtml(r) {
  r = r || {};
  const secs = [];
  for (const mod of CHMO_RESPONSE) {
    if (!mod.applies(r)) continue;
    const v = mod.val(r);
    const lv = mod.levels.find(L => L.when(v, r));
    if (!lv || !lv.plan) continue;
    const ex = mod.extra ? mod.extra(r) : null;
    const border = lv.tag === 'danger' ? 'var(--danger)' : lv.tag === 'warn' ? 'var(--warn)' : 'var(--accent)';
    secs.push('<div style="border:1.5px solid ' + border + ';border-radius:14px;padding:11px 13px;margin-bottom:10px">' +
      '<div class="spread"><b>' + mod.icon + ' ' + esc(mod.name) + '</b><span class="chip ' + (lv.tag === 'danger' ? 'red' : lv.tag === 'warn' ? 'amber' : 'blue') + '">' + esc(lv.grade) + '（' + v + ' ' + mod.unit + '）</span></div>' +
      '<div class="small" style="margin-top:7px;line-height:1.75">' +
      '<div>💊 <b>常见方向：</b>' + esc(lv.plan.meds) + '</div>' +
      '<div>🏠 <b>居家照护：</b>' + esc(lv.plan.care) + '</div>' +
      '<div>🏥 <b>就医时机：</b>' + esc(lv.plan.see) + '</div></div>' +
      (ex ? '<div class="tiny" style="margin-top:6px;color:var(--danger)">⚠️ ' + esc(ex) + '</div>' : '') +
      '</div>');
  }
  if (!secs.length) return '';
  return '<div class="fhead" style="margin-left:0">📋 针对性应对参考（骨髓抑制 · 肝损）</div>' + secs.join('') +
    '<p class="tiny muted" style="margin-top:2px">' + esc(DISCLAIMER) + '</p>';
}

/* ---------- 首页活跃健康预警（只采纳未过期的最新检测值 + 发热症状跨模块联动） ---------- */
function activeHealthAlerts() {
  if (typeof S === 'undefined' || !S) return { alerts: [], refDate: '' };
  const t = typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10);
  const cutoff30 = typeof addDays === 'function' ? addDays(t, -30) : '';
  const labsAsc = [...(S.labs || [])].sort((a, b) => ((a.date || '') + (a.time || '')).localeCompare((b.date || '') + (b.time || '')));
  /* 汇集近30天内每个指标“最新一次”的结果——已被更新的正常结果覆盖的旧异常不再误报 */
  const latestMap = {};
  const latestDates = {};
  let newestDate = '';
  for (const r of labsAsc) {
    if (!r || !r.items) continue;
    if (cutoff30 && r.date && r.date < cutoff30) continue;
    for (const k of Object.keys(r.items)) {
      if (REF[k] && isFinite(r.items[k])) {
        latestMap[k] = r.items[k];
        latestDates[k] = r.date;
        if (r.date > newestDate) newestDate = r.date;
      }
    }
  }
  const alerts = [];
  for (const fn of RULES) {
    try { const a = fn(latestMap); if (a) alerts.push(a); } catch (_) { }
  }
  /* 跨模块联动：近3天症状记录里有发热 ≥38℃ 且近14天最新 NEUT < 1.0 → 置顶粒缺发热急症 */
  const cutoff3 = typeof addDays === 'function' ? addDays(t, -3) : '';
  const feverSym = [...(S.symptoms || [])]
    .filter(x => x && x.type === 'fever' && !x.resolved && (!cutoff3 || x.date >= cutoff3))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
  if (feverSym && feverSym.data && parseFloat(feverSym.data.temp) >= 38) {
    const neutRec = latestLabWith('NEUT', { date: t, time: '23:59' }, 14);
    if (neutRec && neutRec.items.NEUT < 1.0) {
      alerts.unshift({
        level: 'danger',
        title: '🚨 急症警报：发热症状 + 近期粒细胞低下',
        advice: '症状记录到发热 ' + feverSym.data.temp + '℃，且 ' + neutRec.date.slice(5) + ' 中性粒仅 ' + neutRec.items.NEUT + '×10⁹/L，请立即急诊排查粒缺发热！'
      });
    }
  }
  const rank = { danger: 0, warn: 1, info: 2 };
  alerts.sort((a, b) => (rank[a.level] ?? 9) - (rank[b.level] ?? 9));
  return { alerts, refDate: newestDate };
}

/* ---------- 症状即时分级评估与跨模块三向联动 ---------- */
function analyzeSymptom(sym) {
  const alerts = [];
  if (!sym) return { guide: null, alerts };
  const guides = typeof SYMPTOM_GUIDES !== 'undefined' ? SYMPTOM_GUIDES : {};
  const guide = guides[sym.type] || null;
  const d = sym.data || {};
  const t = sym.date || (typeof todayStr === 'function' ? todayStr() : '');

  /* 1) 症状 ↔ 化验联动：发热 / 出血 */
  if (sym.type === 'fever') {
    const temp = parseFloat(d.temp);
    const neutRec = latestLabWith('NEUT', { date: t, time: '23:59' }, 14);
    if (isFinite(temp) && temp >= 38 && neutRec && neutRec.items.NEUT < 1.0) {
      alerts.push({ level: 'danger', title: '🚨 粒缺发热急症红线', advice: '体温 ' + temp + '℃ 且近期中性粒细胞仅 ' + neutRec.items.NEUT + '×10⁹/L（' + neutRec.date.slice(5) + '），请立即急诊并带上血检报告！' });
    } else if (isFinite(temp) && temp >= 38 && typeof S !== 'undefined' && S.meds && S.meds.some(m => m.active !== false && /替莫唑胺|洛莫|化疗/.test((m.name || '') + (m.purpose || '')))) {
      alerts.push({ level: 'warn', title: '化疗期发热提醒', advice: '当前在用化疗药，建议尽快联系主管医生并复查血常规+CRP，排除骨髓抑制期感染。' });
    }
  }
  if (sym.type === 'fall' || /出血|瘀斑|黑便|鼻血/.test((sym.desc || '') + (d.sign || '') + (d.handle || ''))) {
    const pltRec = latestLabWith('PLT', { date: t, time: '23:59' }, 14);
    if (pltRec && pltRec.items.PLT < 100) {
      alerts.push({ level: 'danger', title: '血小板偏低 + 出血/外伤风险', advice: '近期血小板仅 ' + pltRec.items.PLT + '×10⁹/L（' + pltRec.date.slice(5) + '），外伤或出血后请延长按压时间并密切观察头晕头痛、黑便或瘀斑扩大，必要时立即就医。' });
    }
  }

  /* 2) 症状 ↔ 病程联动：术后远期新发癫痫 / 剧烈头痛喷射吐 / 偏瘫加重 */
  if (typeof S !== 'undefined' && S && S.patient && S.patient.surgeryDate && typeof daysBetween === 'function') {
    const postDays = daysBetween(S.patient.surgeryDate, t);
    if (sym.type === 'epilepsy' && postDays > 90) {
      alerts.push({ level: 'warn', title: '术后远期新发/再发癫痫提醒', advice: '距手术已 ' + postDays + ' 天，依据 dGRE 指南，术后晚期新发或发作明显增加时，除按医嘱核对血药浓度外，建议尽早复查头颅 MRI 与多学科评估，排除水肿或病情变化。' });
    }
  }
  if (sym.type === 'epilepsy' && parseFloat(d.duration) >= 5) {
    alerts.push({ level: 'danger', title: '⚠️ 发作 ≥5 分钟属于急救红线', advice: '单次抽搐超过 5 分钟或连续发作未清醒，必须立即呼叫 120 或使用医生预先配备的急救药物，勿塞物入口。' });
  }
  if (sym.type === 'headache' && (parseFloat(d.vas) >= 7 || /吐|视物|意识/.test(d.accomp || ''))) {
    alerts.push({ level: 'danger', title: '警惕颅内压升高信号', advice: '剧烈头痛（VAS≥7）或伴呕吐/视物模糊，提示可能存在脑水肿或颅高压，建议尽快联系主管医生或急诊评估。' });
  }
  if (sym.type === 'vomit' && d.jet === true) {
    alerts.push({ level: 'danger', title: '喷射性呕吐警示', advice: '喷射性呕吐常提示颅内压明显升高，请暂停强行喂水进食，侧卧防误吸并尽快就医。' });
  }
  if (sym.type === 'hemiplegia' && d.change === '加重') {
    alerts.push({ level: 'warn', title: '肢体无力较前加重', advice: '新发或进行性加重的偏瘫需排查脑水肿、出血或病变变化，建议尽早联系主治医生评估。' });
  }
  if (sym.type === 'dvt') {
    alerts.push({ level: 'danger', title: '禁止按摩患肢！', advice: '疑似下肢静脉血栓（单侧肿痛/发红/皮温高）切勿热敷或用力揉捏腿部，以防血栓脱落引起肺栓塞！请尽快就医做下肢血管超声。' });
  }

  /* 3) 症状 ↔ 药品关联提示 */
  if (typeof S !== 'undefined' && S && Array.isArray(S.meds)) {
    const actMeds = S.meds.filter(m => m && m.active !== false);
    const hasMed = re => actMeds.some(m => re.test((m.name || '') + (m.note || '') + (m.purpose || '')));
    if (sym.type === 'constipation' && hasMed(/昂丹司琼|托烷司琼|地塞米松/)) {
      alerts.push({ level: 'info', title: '药物相关提示（便秘）', advice: '在用止吐药（5-HT3拮抗剂）或激素期间极易加重便秘；可询问医生是否启用/调整乳果糖等通便药，避免用力排便。' });
    }
    if (sym.type === 'insomnia' && hasMed(/地塞米松|甲泼尼龙|泼尼松/)) {
      alerts.push({ level: 'info', title: '药物相关提示（失眠）', advice: '激素易引起夜间兴奋与入睡困难；若医嘱允许且非分次给药，可询问医生是否改至晨间顿服，切勿自行停药。' });
    }
    if (sym.type === 'epilepsy' && hasMed(/左乙拉西坦|拉考沙胺|丙戊酸/)) {
      alerts.push({ level: 'info', title: '抗癫痫药复核提示', advice: '请核对今日是否按时服药、有无漏服；切勿自行加量或骤停，并将本次发作时长、形式与诱因记录带给医生。' });
    }
  }
  return { guide, alerts };
}

/* ---------- 专病在用药物安全与交互提醒 ---------- */
function medInteractionAlerts() {
  if (typeof S === 'undefined' || !S || !Array.isArray(S.meds)) return [];
  const act = S.meds.filter(m => m && m.active !== false);
  const alerts = [];
  const names = act.map(m => (m.name || '') + ' ' + (m.purpose || '')).join(' ');
  const isGBM = S.patient && S.patient.profile && (S.patient.profile.whoGrade === '4' || S.patient.profile.subtype === 'gbm');

  if (/卡马西平|奥卡西平|苯妥英/.test(names)) {
    alerts.push({ level: 'warn', title: '抗癫痫药药物交互提醒', advice: '在用药物含肝酶诱导型抗癫痫药（卡马西平/奥卡西平/苯妥英钠），可能加速替莫唑胺等化疗药代谢；下次复诊可与医生讨论是否适合换用非肝酶诱导型一线药（如左乙拉西坦、拉考沙胺），切勿自行换药或骤停。' });
  }
  if (/替莫唑胺/.test(names)) {
    alerts.push({ level: 'info', title: '替莫唑胺饮食与服药提示', advice: '请空腹整粒吞服，服药期间避免西柚（葡萄柚）、杨桃、石榴（强力抑制 CYP3A4 影响代谢）。' });
  }
  if (/地塞米松|甲泼尼龙|泼尼松/.test(names)) {
    alerts.push({ level: 'info', title: '激素使用安全提示', advice: '切勿自行骤停或减量，避免脑水肿反跳；长期使用注意监测血糖/血压与护胃，规律减停方案由医生制定。' });
  }
  if (/奥美拉唑|泮托拉唑|雷贝拉唑|兰索拉唑|艾司奥美/.test(names) && isGBM) {
    alerts.push({ level: 'info', title: '护胃药（PPI）研究警示', advice: '在用质子泵抑制剂（如奥美拉唑类）；2025/2026 研究提示部分强效激活 ALDH1A1 的 PPI 可能不利于 GBM 预后，护胃方案（如改用 H2 受体拮抗剂等）请咨询主治医生。' });
  }
  if (/鱼油|人参皂苷|银杏|丹参/.test(names)) {
    const pltRec = latestLabWith('PLT', null, 30);
    if (pltRec && pltRec.items.PLT < 100) {
      alerts.push({ level: 'warn', title: '补剂与低血小板出血风险', advice: '近期血小板偏低，而鱼油/人参皂苷Rg3等具有一定抗血小板作用，围术期与低血小板期间请务必告知主治医生评估是否停用。' });
    }
  }
  return alerts;
}

/* ============ V2.1 关键时间窗自动引擎（派生自档案 / 治疗 / 用药 / 化验 / 时间线） ============ */
function _findLatestLabAny(labs, keys, t, maxDays) {
  let best = null;
  for (const r of (labs || [])) {
    if (!r || !r.items || !r.date) continue;
    if (maxDays != null) {
      const diff = daysBetween(r.date, t);
      if (diff < 0 || diff > maxDays) continue;
    }
    if (!keys.some(k => r.items[k] != null && isFinite(r.items[k]))) continue;
    if (!best || (r.date + (r.time || '')).localeCompare(best.date + (best.time || '')) > 0) best = r;
  }
  return best;
}

function computeClinicalWindows(st, today) {
  st = st || (typeof S !== 'undefined' ? S : null) || {};
  const t = today || (typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10));
  const p = st.patient || {};
  const pf = p.profile || {};
  const tr = st.treatments || {};
  const tl = st.timeline || [];
  const meds = st.meds || [];
  const labs = st.labs || [];
  const phases = st.phases || [];
  const out = [];

  const gap = (a, b) => (a && b && /^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{4}-\d{2}-\d{2}$/.test(b)) ? daysBetween(a, b) : null;
  const isGbm = pf.subtype === 'gbm' || pf.whoGrade === '4' || pf.idh === 'wildtype';

  /* 1) 术后 48-72h 基线增强 MRI */
  const sxDays = gap(p.surgeryDate, t);
  const has72h = tl.some(x => x && x.mri && x.mri.isBaseline72h);
  if (sxDays != null && sxDays >= 0 && !has72h) {
    if (sxDays <= 14) {
      out.push({
        id: 'postop_baseline_mri', level: 'danger', badge: '术后第' + sxDays + '天',
        title: '核对术后 48~72h 基线增强 MRI',
        detail: '术后 48~72 小时内增强 MRI 是后续鉴别真假进展的唯一对比标尺；若已完成请在「诊疗时间线」标记基线并留存光盘。',
        stageId: 'sx', view: 'timeline'
      });
    } else if (sxDays <= 365) {
      out.push({
        id: 'postop_baseline_mri_arch', level: 'info', badge: '基线片未标',
        title: '补录术后 48~72h 基线 MRI 档案',
        detail: '时间线尚未标记「术后72h基线片」，建议补录图像位置，方便每次复查对比。',
        stageId: 'sx', view: 'timeline'
      });
    }
  }

  /* 2) 术后放疗启动黄金窗 */
  const rtObj = tr.rt || {};
  const hasRtStarted = !!(rtObj.enabled || (rtObj.doneFractions || 0) > 0 || rtObj.startDate ||
    tl.some(x => x && /放疗/.test((x.type || '') + (x.title || ''))) ||
    phases.some(x => x && /放疗|STUPP/i.test(x.name || '') && x.start && x.start <= t));
  if (sxDays != null && sxDays >= 7 && sxDays <= 45 && !hasRtStarted) {
    out.push({
      id: 'rt_start_window', level: sxDays >= 21 ? 'warn' : 'info',
      badge: '术后第' + sxDays + '天',
      title: isGbm ? '放疗黄金启动窗（GBM 建议术后 4 周内）' : '放疗评估定位窗（常规术后 4~6 周）',
      detail: '在切口愈合良好的前提下，建议携病理/分子报告与术后 72h 基线片尽快前往放疗科评估与定位。',
      stageId: 'rt_prep', view: 'pathway'
    });
  }

  /* 3) 放疗后 6-12 周「假性进展」高发窗 & 4) 6-24 月「放射性坏死」观察窗 */
  let rtEnd = rtObj.endDate || '';
  if (!rtEnd) {
    const rtTl = [...tl].filter(x => x && x.type === '放疗' && (x.endDate || x.date))
      .sort((a, b) => ((b.endDate || b.date || '')).localeCompare(a.endDate || a.date || ''))[0];
    if (rtTl) rtEnd = rtTl.endDate || rtTl.date;
  }
  const rtPost = gap(rtEnd, t);
  if (rtPost != null && rtPost >= 28 && rtPost <= 90) {
    const wk = Math.max(4, Math.round(rtPost / 7));
    out.push({
      id: 'pseudo_window', level: 'warn', badge: '放疗后' + wk + '周',
      title: '「假性进展」高发鉴别窗（放疗后 6~12 周）',
      detail: (pf.mgmt === 'methylated' ? '档案为 MGMT 甲基化阳性，此阶段强化增大高达 90% 可能为假性进展。' : '放化疗后炎症水肿可导致强化范围暂时增大。') +
        '若片子见变化请点开鉴别卡，携带灌注/MRS 信息与医生讨论。',
      stageId: 'followup', view: 'mriDiff'
    });
  } else if (rtPost != null && rtPost >= 180 && rtPost <= 730) {
    out.push({
      id: 'rn_window', level: 'info', badge: '放疗后' + Math.floor(rtPost / 30) + '月',
      title: '放射性坏死（RN）关注窗（放疗后 6~24 月）',
      detail: '此期间若影像呈“奶酪样/皂泡样”强化伴大片白质水肿，需依 EANO 共识结合灌注与氨基酸 PET 与复发鉴别。',
      stageId: 'followup', view: 'mriDiff'
    });
  }

  /* 5) 替莫唑胺 5+23 周期第 14-21 天骨髓抑制谷底复查血常规 */
  for (const m of meds) {
    if (!m || m.active === false || !m.cycle || m.cycle.mode === 'pause' || !m.cycle.start) continue;
    const is523 = m.cycle.mode === '5-23' || (+m.cycle.on === 5 && +m.cycle.off === 23);
    if (!is523) continue;
    const el = gap(m.cycle.start, t);
    if (el == null || el < 0) continue;
    const cyc = Math.floor(el / 28) + 1;
    const dayIn = (el % 28) + 1;
    if (dayIn >= 10 && dayIn <= 22) {
      const recentBlood = _findLatestLabAny(labs, ['NEUT', 'PLT', 'WBC'], t, 7);
      if (!recentBlood) {
        out.push({
          id: 'tmz_nadir_' + m.id, level: 'warn', badge: '周期D' + dayIn,
          title: '「' + m.name + '」第' + cyc + '周期谷底血象窗',
          detail: '5+23 给药后第 14~21 天最易出现中性粒/血小板降低，近 7 天暂无血常规记录，请按医嘱安排复查血常规。',
          stageId: 'adj', view: 'labs'
        });
      }
    }
  }

  /* 6) 定期增强 MRI 随访周期提醒 */
  const latestMri = [...tl]
    .filter(x => x && (x.type === '影像(MRI/CT)' || /MRI|核磁/i.test(x.title || '')) && x.date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (latestMri) {
    const interval = (pf.whoGrade === '1' || pf.whoGrade === '2' || pf.subtype === 'oligo_1p19q') ? 180 : 90;
    const sinceMri = gap(latestMri.date, t);
    if (sinceMri != null && sinceMri >= interval - 14) {
      out.push({
        id: 'mri_followup_due', level: sinceMri > interval ? 'warn' : 'info',
        badge: '距上次片' + sinceMri + '天',
        title: sinceMri > interval ? '增强头颅 MRI 复查已近/满 ' + Math.round(sinceMri / 30) + ' 个月' : '即将进入定期增强头颅 MRI 复查窗',
        detail: '复查前可点击先生成匿名「复诊问诊小抄」，并带齐术后 72h 基线片光盘同院对照。',
        stageId: 'followup', view: 'briefing'
      });
    }
  }

  /* 7) 术后 6 个月黄金神经康复期 */
  if (sxDays != null && sxDays >= 0 && sxDays <= 180) {
    out.push({
      id: 'golden_rehab', level: 'info', badge: '黄金康复剩' + (180 - sxDays) + '天',
      title: '术后 6 个月神经功能与隐性损伤黄金康复期',
      detail: '术后半年内大脑神经代偿能力最强，在无颅高压前提下建议点击进入「指南 → 护理与康复」每日打卡康复练习。',
      stageId: 'palliative', view: 'knowledge', kbTab: 'care'
    });
  }

  const rank = { danger: 0, warn: 1, info: 2 };
  out.sort((a, b) => (rank[a.level] ?? 9) - (rank[b.level] ?? 9));
  return out;
}

/* ============ V2.1 假性进展 / 放射性坏死 / 真性复发线索梳理器（非诊断定性） ============ */
function scoreMriDiff(windowKey, flags) {
  const f = new Set(Array.isArray(flags) ? flags : []);
  const has = k => f.has(k);

  const buckets = {
    pseudo: { id: 'pseudo', name: '假性进展（治疗有效后一过性反应）', badge: 'amber', score: 0, clues: [], advice: '通常先严密短期随访并保留目前有效治疗节奏，避免过早停药或误判失败；若水肿有症状由医生评估对症支持。' },
    rn: { id: 'rn', name: '放射性坏死（迟发性局部血管/组织反应）', badge: 'blue', score: 0, clues: [], advice: '不可逆但并非肿瘤生长；轻症观察，水肿压迫明显时临床常在医生评估下考虑激素或贝伐珠单抗等方案。' },
    recur: { id: 'recur', name: '肿瘤真性进展 / 复发（需重点排除）', badge: 'red', score: 0, clues: [], advice: '提示可能存在活跃肿瘤细胞或新生血管；需尽早进入神经外科+放疗+肿瘤内科多学科（MDT）讨论后续方案。' }
  };
  if (windowKey === 'postop_early') {
    buckets.ischemia = { id: 'ischemia', name: '术后急性/亚急性脑缺血演化', badge: 'green', score: 2, clues: ['处于术后早期（<4周），术区边缘可因血供改变呈脑回样强化'], advice: '立即拿术后 48~72 小时基线片里的 DWI/ADC 序列与本次片对照，往往是缺血自然演变而非早期复发。' };
  }

  /* 假性进展权重 */
  if (windowKey === 'rt_6_12w') { buckets.pseudo.score += 4; buckets.pseudo.clues.push('处于放化疗结束后 6~12 周假性进展经典高发期'); }
  else if (windowKey === 'rt_3_6m') { buckets.pseudo.score += 2; buckets.pseudo.clues.push('放疗后 3~6 个月内仍存在延迟性假性进展可能'); }
  else if (windowKey === 'rt_gt_2y') { buckets.pseudo.score -= 3; }
  if (has('mgmt_pos')) { buckets.pseudo.score += 3; buckets.pseudo.clues.push('MGMT 启动子甲基化阳性，放化疗后出现假性进展的概率显著高于非甲基化人群'); }
  if (has('rcbv_low')) { buckets.pseudo.score += 4; buckets.pseudo.clues.push('DSC 灌注 rCBV 未升高/降低，不支持高血供肿瘤血管增生'); }
  if (has('adc_high')) { buckets.pseudo.score += 2; buckets.pseudo.clues.push('ADC 升高倾向血管源性水肿而非高细胞密度肿瘤'); }
  if (has('enhance_up')) { buckets.pseudo.score += 1; buckets.pseudo.clues.push('强化灶扩大在放化疗后早期很常见，不能单凭此项定性复发'); }
  if (has('rcbv_high')) buckets.pseudo.score -= 2;
  if (has('corpus_callosum')) buckets.pseudo.score -= 3;

  /* 放射性坏死权重 */
  if (windowKey === 'rt_6_24m') { buckets.rn.score += 4; buckets.rn.clues.push('处于放疗后 6~24 个月放射性坏死（RN）主要出现期'); }
  else if (windowKey === 'rt_gt_2y') { buckets.rn.score += 3; buckets.rn.clues.push('放疗 2 年后仍可出现迟发性放射性脑损伤'); }
  else if (windowKey === 'postop_early') { buckets.rn.score -= 4; }
  if (has('cheese_bubble')) { buckets.rn.score += 5; buckets.rn.clues.push('“奶酪样/皂泡样”内多囊强化是放射性坏死典型影像貌'); }
  if (has('rcbv_low')) { buckets.rn.score += 4; buckets.rn.clues.push('坏死核心血流灌注 rCBV 降低'); }
  if (has('adc_high')) { buckets.rn.score += 2; buckets.rn.clues.push('坏死液化导致水分子弥散偏自由（ADC 升高）'); }
  if (has('corpus_callosum')) buckets.rn.score -= 2;

  /* 真性复发/进展权重 */
  if (has('rcbv_high')) { buckets.recur.score += 5; buckets.recur.clues.push('DSC 灌注 rCBV 明显升高提示活跃肿瘤新生血管'); }
  if (has('adc_low')) { buckets.recur.score += 4; buckets.recur.clues.push('DWI 高/ADC 降低提示细胞密集度增高，须高度重视'); }
  if (has('corpus_callosum')) { buckets.recur.score += 5; buckets.recur.clues.push('强化跨向胼胝体或沿白质纤维束蔓延高度提示真性进展'); }
  if (has('new_symptom')) { buckets.recur.score += 2; buckets.recur.clues.push('伴进行性神经功能缺损加重，需尽快由主治医生面诊核查'); }
  if (windowKey === 'rt_gt_2y') { buckets.recur.score += 3; buckets.recur.clues.push('放疗 2 年后新强化灶应优先排查实质性复发'); }
  if (has('rcbv_low')) buckets.recur.score -= 2;

  if (buckets.ischemia) {
    if (has('adc_low')) { buckets.ischemia.score += 5; buckets.ischemia.clues.push('DWI 高信号 / ADC 降低可见于早期缺血细胞毒性水肿'); }
    if (has('rcbv_low')) { buckets.ischemia.score += 3; buckets.ischemia.clues.push('缺血区域呈低灌注表现'); }
  }

  const list = Object.values(buckets)
    .sort((a, b) => b.score - a.score)
    .map((b, idx) => ({
      ...b,
      tier: (idx === 0 && b.score >= 3) ? '重点核对方向' : b.score > 0 ? '并行排查方向' : '当前线索较少'
    }));

  const nextChecks = ['对照术后 48~72 小时基线增强 MRI 原片与上次复查片'];
  if (!has('rcbv_high') && !has('rcbv_low')) nextChecks.push('询问医生是否加做脑灌注（DSC / PWI）观察 rCBV 血供');
  nextChecks.push('依 EANO 2026 共识，疑难情况可与医生探讨 MR 波谱（MRS）或氨基酸 PET 联合鉴别');

  return {
    candidates: list,
    nextChecks,
    disclaimer: '以上仅为依据时间窗与报告字面关键词生成的复诊沟通线索，绝对不能替代放射科及主治医生的正式诊断。'
  };
}

/* ============ V2.1 个人化禁忌/交互匹配引擎（扫描在用药 / 化验 / 档案） ============ */
function matchPersonalTaboos(st, tabooDb) {
  st = st || (typeof S !== 'undefined' ? S : null) || {};
  const db = Array.isArray(tabooDb) ? tabooDb : (typeof TABOO_QUERY_DB !== 'undefined' ? TABOO_QUERY_DB : []);
  const meds = (st.meds || []).filter(m => m && m.active !== false);
  const pf = (st.patient && st.patient.profile) || {};
  const t = typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10);
  const medText = meds.map(m => (m.name || '') + ' ' + (m.purpose || '')).join(' ');

  const pltRec = _findLatestLabAny(st.labs, ['PLT'], t, 30);
  const neutRec = _findLatestLabAny(st.labs, ['NEUT'], t, 30);
  const wbcRec = _findLatestLabAny(st.labs, ['WBC'], t, 30);
  const gluRec = _findLatestLabAny(st.labs, ['GLU'], t, 30);
  const sxGap = (st.patient && st.patient.surgeryDate && /^\d{4}-\d{2}-\d{2}$/.test(st.patient.surgeryDate))
    ? daysBetween(st.patient.surgeryDate, t) : null;

  const activeFlags = {};
  if (/替莫唑胺|tmz/i.test(medText)) activeFlags.tmz = '当前在用替莫唑胺';
  if (/地塞米松|甲泼尼龙|泼尼松/.test(medText) || (st.treatments && st.treatments.steroids && st.treatments.steroids.enabled)) {
    activeFlags.steroid = '当前使用/递减激素';
  }
  if (/卡马西平|奥卡西平|苯妥英/.test(medText)) activeFlags.eiaed = '在用肝酶诱导抗癫痫药';
  if (/左乙拉西坦|拉考沙胺|丙戊酸|卡马西平|奥卡西平/.test(medText)) activeFlags.aed = '在用抗癫痫药';
  if (/奥美拉唑|泮托拉唑|雷贝拉唑|兰索拉唑|艾司奥美/.test(medText)) activeFlags.ppi = '在用 PPI 护胃药';
  if (/昂丹司琼|托烷司琼|格拉司琼/.test(medText)) activeFlags.anti_emetic = '在用 5-HT3 止吐药';
  if (/鱼油|人参皂苷|银杏|丹参/.test(medText)) activeFlags.supp_bleed = '在用活血/抗血小板类补剂';
  if (pltRec && pltRec.items.PLT < 100) activeFlags.low_plt = '近30天血小板 ' + pltRec.items.PLT + ' (<100)';
  if ((neutRec && neutRec.items.NEUT < 1.5) || (wbcRec && wbcRec.items.WBC < 3.5)) {
    activeFlags.low_wbc = neutRec && neutRec.items.NEUT < 1.5
      ? ('近30天中性粒 ' + neutRec.items.NEUT + ' (<1.5)')
      : ('近30天白细胞 ' + wbcRec.items.WBC + ' (<3.5)');
  }
  if (gluRec && gluRec.items.GLU >= 7.0) activeFlags.high_glu = '近30天血糖偏高 (' + gluRec.items.GLU + ')';
  if (pf.whoGrade === '4' || pf.subtype === 'gbm' || pf.idh === 'wildtype') activeFlags.gbm = '档案为 GBM / 4级';
  if (sxGap != null && sxGap >= 0 && sxGap <= 30) activeFlags.postop_30 = '术后 ' + sxGap + ' 天内';

  const hits = [];
  for (const item of db) {
    if (!item || !Array.isArray(item.triggers) || !item.triggers.length) continue;
    const reasons = item.triggers.map(k => activeFlags[k]).filter(Boolean);
    if (reasons.length) hits.push({ item, reasons });
  }
  const rank = { red: 0, amber: 1, green: 2 };
  hits.sort((a, b) => (rank[a.item.level] ?? 9) - (rank[b.item.level] ?? 9));
  return hits;
}
