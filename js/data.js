'use strict';
/* ============ 数据层：参考范围 / 智能提示规则 / OCR解析 / 预设 / 知识库 / 示例数据 ============ */

/* ---------- 检验参考范围 ---------- */
const REF = {
  WBC:     { name: '白细胞',       unit: '×10⁹/L', lo: 3.5,  hi: 9.5 },
  NEUT:    { name: '中性粒细胞#',  unit: '×10⁹/L', lo: 1.8,  hi: 6.3 },
  NEUT_PCT:{ name: '中性粒细胞%',  unit: '%',      lo: 40,   hi: 75 },
  LYM:     { name: '淋巴细胞#',    unit: '×10⁹/L', lo: 1.1,  hi: 3.2 },
  RBC:     { name: '红细胞',       unit: '×10¹²/L',lo: 3.5,  hi: 5.8 },
  HGB:     { name: '血红蛋白',     unit: 'g/L',    lo: 115,  hi: 175 },
  HCT:     { name: '红细胞压积',   unit: '%',      lo: 35,   hi: 50 },
  PLT:     { name: '血小板',       unit: '×10⁹/L', lo: 125,  hi: 350 },
  ALT:     { name: '谷丙转氨酶',   unit: 'U/L',    lo: 7,    hi: 50 },
  AST:     { name: '谷草转氨酶',   unit: 'U/L',    lo: 13,   hi: 40 },
  TBIL:    { name: '总胆红素',     unit: 'µmol/L', lo: 3.4,  hi: 20.5 },
  ALB:     { name: '白蛋白',       unit: 'g/L',    lo: 40,   hi: 55 },
  CREA:    { name: '肌酐',         unit: 'µmol/L', lo: 41,   hi: 111 },
  BUN:     { name: '尿素氮',       unit: 'mmol/L', lo: 2.9,  hi: 8.2 },
  GLU:     { name: '空腹血糖',     unit: 'mmol/L', lo: 3.9,  hi: 6.1 },
  K:       { name: '血钾',         unit: 'mmol/L', lo: 3.5,  hi: 5.3 },
  NA:      { name: '血钠',         unit: 'mmol/L', lo: 137,  hi: 147 },
  CA:      { name: '血钙',         unit: 'mmol/L', lo: 2.11, hi: 2.52 },
  CRP:     { name: 'C反应蛋白',    unit: 'mg/L',   lo: 0,    hi: 10 },
  TEMP:    { name: '体温',         unit: '℃',      lo: 35.5, hi: 37.2 },
  HR:      { name: '心率',         unit: '次/分',  lo: 60,   hi: 100 },
  BP_SYS:  { name: '收缩压',       unit: 'mmHg',   lo: 90,   hi: 139 },
  BP_DIA:  { name: '舒张压',       unit: 'mmHg',   lo: 60,   hi: 89 },
  SPO2:    { name: '血氧饱和度',   unit: '%',      lo: 95,   hi: 100 },
  WT:      { name: '体重',         unit: 'kg',     lo: 0,    hi: 500 }
};
/* 关键项目分级覆盖（避免"中度贫血标红"这类误判） */
const LVL_OVERRIDE = {
  HGB: n => n < 70 ? 'danger' : n < 90 ? 'warn' : n < 115 ? 'info' : null,
  PLT: n => n < 50 ? 'danger' : n < 100 ? 'warn' : null,
  NEUT: n => n < 0.5 ? 'danger' : n < 1.0 ? 'danger' : n < 1.5 ? 'warn' : null,
  WBC: n => n < 2.0 ? 'danger' : n < 3.5 ? 'warn' : n > 15 ? 'warn' : null,
  ALT: n => n >= 120 ? 'danger' : n >= 80 ? 'warn' : n > 50 ? 'info' : null,
  AST: n => n >= 120 ? 'danger' : n >= 80 ? 'warn' : n > 40 ? 'info' : null,
  TEMP: n => n >= 38 ? 'danger' : n >= 37.3 ? 'warn' : n < 35.5 ? 'danger' : null,
  K: n => n < 3.0 ? 'danger' : n < 3.5 ? 'warn' : n > 6.0 ? 'danger' : n > 5.3 ? 'warn' : null,
  NA: n => n < 125 ? 'danger' : n < 130 ? 'warn' : n > 150 ? 'warn' : null,
  GLU: n => n < 3.0 ? 'danger' : n < 3.9 ? 'warn' : n > 16.7 ? 'danger' : n > 7 ? 'warn' : null,
  BP_SYS: n => n >= 180 ? 'danger' : n >= 140 ? 'warn' : n < 90 ? 'warn' : null,
  BP_DIA: n => n >= 110 ? 'danger' : n >= 90 ? 'warn' : n < 60 ? 'warn' : null,
  SPO2: n => n < 90 ? 'danger' : n < 95 ? 'warn' : null,
  ALB: n => n < 30 ? 'danger' : n < 35 ? 'warn' : null,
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
  return { dir, level, text: dir === 'low' ? '偏低↓' : '偏高↑', ref: r.lo + ' ~ ' + r.hi };
}

/* ---------- 化验单OCR别名解析 ---------- */
const LAB_ALIASES = [
  ['NEUT', ['中性粒细胞绝对值', '中性粒细胞数目', '中性粒细胞计数', '中性粒细胞#', '中性粒细胞数']],
  ['NEUT_PCT', ['中性粒细胞百分比', '中性粒细胞比率', '中性粒细胞的百分', '中性细胞比率']],
  ['LYM', ['淋巴细胞绝对值', '淋巴细胞数目', '淋巴细胞计数']],
  ['WBC', ['白细胞计数', '白细胞数目', '白细胞数', '白细胞', 'wbc']],
  ['RBC', ['红细胞计数', '红细胞数目', '红细胞']],
  ['HGB', ['血红蛋白浓度', '血红蛋白测定', '血红蛋白', 'hgb', 'hb']],
  ['HCT', ['红细胞压积', '血细胞比容', '红细胞比容', 'hct']],
  ['PLT', ['血小板计数', '血小板数目', '血小板分布宽度'].slice(0, 3)],
  ['ALT', ['丙氨酸氨基转移酶', '丙氨酸转氨酶', '谷丙转氨酶', 'alt']],
  ['AST', ['天门冬氨酸氨基转移酶', '天冬氨酸氨基转移酶', '谷草转氨酶', 'ast']],
  ['TBIL', ['总胆红素', 'tbil']],
  ['ALB', ['白蛋白', 'alb']],
  ['CREA', ['血肌酐', '肌酐', 'crea']],
  ['BUN', ['尿素氮', '尿素', 'bun']],
  ['GLU', ['空腹血糖', '葡萄糖测定', '葡萄糖', '血糖', 'glu']],
  ['K', ['血钾', '钾离子', '钾']],
  ['NA', ['血钠', '钠离子', '钠']],
  ['CA', ['血钙', '钙离子', '钙']],
  ['CRP', ['c反应蛋白', '超敏c反应蛋白', 'c-反应蛋白']],
  ['TEMP', ['体温']],
  ['HR', ['心率', '脉搏']],
  ['SPO2', ['血氧饱和度', '血氧']],
  ['WT', ['体重']]
];
const LAB_RULES = LAB_ALIASES.map(([key, aliases]) => ({
  key,
  re: new RegExp('(?:' + aliases.sort((a, b) => b.length - a.length).join('|') + ')[^0-9\-\\.]{0,8}(-?[0-9]+\\.?[0-9]*)', 'i')
}));
/* 中文别名模糊纠错：OCR 常把项目名识别错（如"白细胞"→"白细肥"），用编辑距离匹配最近的已知别名 */
function levDist(a, b) {
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  let prev = new Array(n + 1), cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    const t = prev; prev = cur; cur = t;
  }
  return prev[n];
}
const ALIAS_FLAT = [];
LAB_ALIASES.forEach(([key, list]) => list.forEach(a => ALIAS_FLAT.push({ key, a: a.toLowerCase() })));
function fuzzyMatchKey(label) {
  label = label.toLowerCase();
  if (label.length < 2) return null;
  let best = null, bestD = 1e9;
  for (const { key, a } of ALIAS_FLAT) {
    if (Math.abs(a.length - label.length) > 4) continue;
    const d = levDist(label, a);
    if (d < bestD) { bestD = d; best = key; }
  }
  /* 短别名从严、长别名从宽，避免"血钙/血糖"这类误绑 */
  const th = best ? (best.length <= 2 ? 1 : best.length <= 4 ? 2 : 3) : 0;
  return best && bestD <= th ? best : null;
}
/* 生理范围兜底：小数点丢失时（如体温368、血小板1180）按范围自动除10修复 */
const RANGE_FIX = { TEMP: [33, 43], HGB: [30, 260], PLT: [10, 800], GLU: [1.1, 40], K: [1.2, 8], CREA: [15, 1500], WBC: [0.3, 80], NEUT: [0.05, 45], LYM: [0.05, 20], RBC: [1, 9], NEUT_PCT: [5, 100], ALB: [15, 70], ALT: [3, 1500], AST: [3, 1500] };
function fixDecimal(key, v0) {
  const rg = RANGE_FIX[key];
  if (!rg) return v0;
  let v = v0;
  for (let i = 0; i < 4; i++) {
    if (v >= rg[0] && v <= rg[1]) return v;
    const v2 = v / 10;
    if (v2 >= rg[0] && v2 <= rg[1]) return Math.round(v2 * 100) / 100;
    v = v2;
  }
  return v;
}
/* 数值智能截取：OCR 常把上标单位（10⁹/L）读成数字（"118 10⁹/L"→"1181079/L"）。
   整体在生理范围内直接采用（小数位异常多时取最短带小数点前缀）；
   否则优先整体除10修复，再不行取最长纯数字范围内前缀。 */
function smartValue(key, numStr) {
  const rg = RANGE_FIX[key];
  const v0 = parseFloat(numStr);
  if (!rg || !isFinite(v0)) return v0;
  if (v0 >= rg[0] && v0 <= rg[1]) {
    const mDot = numStr.indexOf('.');
    if (mDot > -1 && (numStr.length - mDot - 1) > 2) {
      for (let len = mDot + 2; len <= numStr.length - 1; len++) {
        const s = numStr.slice(0, len);
        if (!/^-?\d+\.\d+$/.test(s)) continue;
        const v = parseFloat(s);
        if (v >= rg[0] && v <= rg[1]) return v;
      }
    }
    return v0;
  }
  const vf = fixDecimal(key, v0);
  if (vf >= rg[0] && vf <= rg[1]) return vf;
  for (let len = numStr.length - 1; len >= 1; len--) {
    const s = numStr.slice(0, len);
    if (!/^-?\d+(\.\d+)?$/.test(s)) continue;
    const v = parseFloat(s);
    if (v >= rg[0] && v <= rg[1]) return v;
  }
  return vf;
}
function parseLabText(text) {
  const out = { items: {}, bp: null };
  const lines = String(text || '').split(/[\r\n;；]+/);
  for (let raw of lines) {
    /* 去空格便于中英混排匹配；数值与单位粘连处（如"3.2 10^9/L"）插分隔符；千分位逗号去除 */
    const line = raw.replace(/\s+/g, '').replace(/(\d)[,，](\d{3})/g, '$1$2').replace(/(\d)(?:10\^|10\*|×10|x10|X10|\*10|10E|10e)/g, '$1@$2');
    if (!line) continue;
    let matched = false;
    /* 一行可能含多个项目（如"体温36.8℃ 血压132/86 体重65.5kg"），逐规则扫描、每规则至多记一次 */
    for (const rule of LAB_RULES) {
      if (out.items[rule.key] != null) continue;
      const m = line.match(rule.re);
      if (m) { const n = parseFloat(m[1]); if (isFinite(n)) { out.items[rule.key] = smartValue(rule.key, m[1]); matched = true; } }
    }
    if (!matched) {
      /* 本行所有精确别名都没中：取行首非数字段做模糊/包含匹配（OCR误识"肌酐→肌栈/AILET"等） */
      const label = (line.match(/^[^0-9@\-.]+/) || [''])[0];
      if (label.length >= 2) {
        const low = label.toLowerCase();
        let key = null;
        /* 先试包含关系：长别名(≥4字符)被完整包含即认定（如"ailetcrea"含"crea"） */
        for (const { key: k, a } of ALIAS_FLAT) {
          if (a.length >= 4 && (low.includes(a) || label.includes(a))) { key = k; break; }
        }
        /* 再试编辑距离最近匹配 */
        if (!key) key = fuzzyMatchKey(label);
        if (key && out.items[key] == null) {
          const tail = line.slice(label.length).match(/(-?[0-9][0-9\.]*)/);
          if (tail) out.items[key] = smartValue(key, tail[1]);
        }
      }
    }
    if (!out.bp) {
      const bm = line.match(/(\d{2,3})[\/\\](\d{2,3})/);
      if (bm) { const s = +bm[1], d = +bm[2]; if (s >= 60 && s <= 260 && d >= 40 && d <= 160) out.bp = { sys: s, dia: d }; }
    }
  }
  return out;
}

/* ---------- 智能提示规则引擎 ---------- */
const DISCLAIMER = '以上提示由工具自动生成，仅供照护参考，不能替代医生诊断；用药调整请务必以主治医生意见为准。';
const RULES = [
  { test: r => r.TEMP != null && r.TEMP >= 38 && r.NEUT != null && r.NEUT < 1.0, level: 'danger', title: '⚠️ 急症警报：发热+白细胞低下', advice: '体温≥38℃且中性粒细胞<1.0，可能是"发热性中性粒细胞减少"，属化疗期急症。请立即前往急诊，告知医生正在化疗，带上血检报告。' },
  { test: r => r.TEMP != null && r.TEMP >= 38.5, level: 'danger', title: '高热（≥38.5℃）', advice: '物理降温+多喝水，尽快就医查血常规和感染源；正在化疗期间请直接联系主管医生或急诊。' },
  { test: r => r.TEMP != null && r.TEMP >= 38 && r.TEMP < 38.5, level: 'warn', title: '发热（38.0~38.5℃）', advice: '4小时后再测一次并记录；若正在化疗，建议尽快查血常规，警惕感染。持续发热请就医。' },
  { test: r => r.TEMP != null && r.TEMP >= 37.3 && r.TEMP < 38, level: 'info', title: '低热（37.3~38℃）', advice: '多休息多喝水，4小时复测；若持续超过24小时或伴寒战，联系医生。' },
  { test: r => r.TEMP != null && r.TEMP < 35.5, level: 'danger', title: '体温过低', advice: '注意保暖，1小时后复测；持续偏低请就医。' },
  { test: r => r.NEUT != null && r.NEUT < 0.5, level: 'danger', title: '粒细胞严重缺乏（<0.5）', advice: '感染风险极高：立即联系医生/急诊；戴口罩、避免去人多场所，注意口腔和肛周清洁，食物须彻底做熟。通常需升白治疗并暂停化疗。' },
  { test: r => r.NEUT != null && r.NEUT >= 0.5 && r.NEUT < 1.0, level: 'danger', title: '白细胞低下（中性粒<1.0）', advice: '按替莫唑胺说明书，本周期通常需暂停化疗并行升白治疗；3~7天复查血常规。注意防感染：戴口罩、勤洗手、不吃生冷。' },
  { test: r => r.NEUT != null && r.NEUT >= 1.0 && r.NEUT < 1.5, level: 'warn', title: '白细胞偏低（中性粒1.0~1.5）', advice: '按说明书惯例，下一周期通常需减量25%或推迟；请把报告带给主治医生决定，切勿自行调整药量。' },
  { test: r => r.PLT != null && r.PLT < 20, level: 'danger', title: '血小板极低（<20）', advice: '自发出血风险高，立即就医；绝对避免磕碰、用力擤鼻、用力排便，观察牙龈出血、皮肤瘀斑、黑便、剧烈头痛。' },
  { test: r => r.PLT != null && r.PLT >= 20 && r.PLT < 50, level: 'danger', title: '血小板过低（<50）', advice: '出血风险高，通常需暂停化疗，尽快联系医生。防跌倒磕碰，软毛牙刷刷牙，观察皮肤瘀点瘀斑。' },
  { test: r => r.PLT != null && r.PLT >= 50 && r.PLT < 75, level: 'warn', title: '血小板偏低（50~75）', advice: '一般建议暂停化疗待复查恢复；减少剧烈活动，防跌倒磕碰，7天左右复查。' },
  { test: r => r.PLT != null && r.PLT >= 75 && r.PLT < 100, level: 'warn', title: '血小板偏低（75~100）', advice: '按说明书惯例，下一周期通常减量25%；请与主治医生确认下一周期方案。' },
  { test: r => r.HGB != null && r.HGB < 70, level: 'danger', title: '重度贫血（<70）', advice: '面色苍白、心慌气短明显时尽快就医，医生可能建议输血；起立动作放慢防晕厥。' },
  { test: r => r.HGB != null && r.HGB >= 70 && r.HGB < 90, level: 'warn', title: '中度贫血（70~90）', advice: '多休息、慢起身；饮食加强红肉、动物肝脏、深色蔬菜，配合维C促吸收；复查看是否需升血治疗。' },
  { test: r => r.HGB != null && r.HGB >= 90 && r.HGB < 115, level: 'info', title: '轻度贫血（90~115）', advice: '加强营养：每天保证鸡蛋、瘦肉、鱼虾等蛋白质；2周后复查血常规。' },
  { test: r => (r.ALT != null && r.ALT >= 120) || (r.AST != null && r.AST >= 120), level: 'danger', title: '转氨酶明显升高（肝损伤）', advice: '提示肝损伤较明显，通常需暂停化疗并保肝治疗；尽快联系医生复查肝功能，暂停一切保健品和不明草药。' },
  { test: r => (r.ALT != null && r.ALT >= 80 && r.ALT < 120) || (r.AST != null && r.AST >= 80 && r.AST < 120), level: 'warn', title: '转氨酶升高（2倍以上）', advice: '注意休息、清淡饮食；医生可能开保肝药，1~2周复查肝功能。' },
  { test: r => (r.ALT != null && r.ALT > 50 && r.ALT < 80) || (r.AST != null && r.AST > 40 && r.AST < 80), level: 'info', title: '转氨酶轻度升高', advice: '多休息、避免油腻酒精；2周内复查肝功能。' },
  { test: r => r.ALB != null && r.ALB < 35, level: 'warn', title: '白蛋白偏低（营养不良）', advice: '加强营养：每日鸡蛋1-2个+奶制品+瘦肉鱼虾，少食多餐；明显水肿或食欲极差时咨询医生营养科。' },
  { test: r => r.CREA != null && r.CREA > 111, level: 'warn', title: '肌酐升高（肾功能）', advice: '无禁忌时多喝水；避免自行服用止痛药（布洛芬等）伤肾；1~2周复查肾功能。' },
  { test: r => r.K != null && r.K < 3.0, level: 'danger', title: '血钾过低（<3.0）', advice: '可引起乏力、心律失常，尽快就医补钾；就医前避免剧烈活动。' },
  { test: r => r.K != null && r.K >= 3.0 && r.K < 3.5, level: 'warn', title: '血钾偏低', advice: '多吃香蕉、橙子、土豆、菠菜等富钾食物；呕吐腹泻会加重，1周复查电解质。' },
  { test: r => r.K != null && r.K > 6.0, level: 'danger', title: '血钾过高（>6.0）', advice: '可引起心律失常，立即就医。' },
  { test: r => r.NA != null && r.NA < 130, level: 'warn', title: '血钠偏低', advice: '脑瘤患者常见低钠（与激素、抗利尿激素异常有关），伴乏力、恶心、嗜睡时及时就诊；勿自行大量喝水。' },
  { test: r => r.GLU != null && r.GLU > 16.7, level: 'danger', title: '血糖过高（>16.7）', advice: '可能与激素（地塞米松）有关；尽快联系医生调整，控制甜食和主食，多监测血糖。' },
  { test: r => r.GLU != null && r.GLU >= 7 && r.GLU <= 16.7, level: 'warn', title: '血糖偏高', advice: '激素治疗期间常见；控制甜食，规律进餐，复查时告知医生。' },
  { test: r => r.GLU != null && r.GLU < 3.0, level: 'danger', title: '低血糖（<3.0）', advice: '立即吃糖块/喝糖水，坐下或躺下休息，15分钟后复测；常备糖果。' },
  { test: r => r.GLU != null && r.GLU >= 3.0 && r.GLU < 3.9, level: 'warn', title: '血糖偏低', advice: '及时加餐（饼干、水果），随身带糖块，避免空腹外出。' },
  { test: r => r.BP_SYS != null && (r.BP_SYS >= 180 || r.BP_DIA >= 110), level: 'danger', title: '血压过高', advice: '静坐休息5分钟后复测；仍高请就医。激素（地塞米松）期间血压容易升高，就诊时告知医生。' },
  { test: r => r.BP_SYS != null && ((r.BP_SYS >= 140 && r.BP_SYS < 180) || (r.BP_DIA >= 90 && r.BP_DIA < 110)), level: 'warn', title: '血压偏高', advice: '每天固定时间测量记录，就诊时把记录给医生看；低盐饮食。' },
  { test: r => r.BP_SYS != null && r.BP_SYS < 90, level: 'warn', title: '血压偏低', advice: '注意头晕和跌倒，起身要慢（三个30秒：醒后躺30秒、坐30秒、站30秒）；无禁忌时适当多喝水。' },
  { test: r => r.SPO2 != null && r.SPO2 < 90, level: 'danger', title: '血氧过低（<90%）', advice: '保持安静坐位，立即就医。' },
  { test: r => r.SPO2 != null && r.SPO2 >= 90 && r.SPO2 < 95, level: 'warn', title: '血氧偏低', advice: '静息5分钟后复测手指血氧（注意手暖）；持续偏低需就医。' },
  { test: r => r.CRP != null && r.CRP > 10, level: 'info', title: 'C反应蛋白升高', advice: '提示可能有炎症或感染，请结合体温和症状咨询医生。' }
];
/* 替莫唑胺血象剂量参考（说明书标准） */
function tmzGuidance(r) {
  if (r.NEUT == null && r.PLT == null) return null;
  const anc = r.NEUT == null ? 9 : r.NEUT, plt = r.PLT == null ? 999 : r.PLT;
  let cond, dose;
  if (anc < 1.0 || plt < 50) { cond = '中性粒<1.0 或 血小板<50'; dose = '本周期通常需暂停化疗：联系医生行升白/升板治疗，3~7天复查血常规后由医生评估恢复。'; }
  else if (anc < 1.5 || plt < 75) { cond = '中性粒1.0~1.5 或 血小板50~75'; dose = '血象未达全量标准：通常暂缓下一周期服药，复查血常规后由医生决定。'; }
  else if (anc < 1.8 || plt < 100) { cond = '中性粒1.5~1.8 或 血小板75~100'; dose = '按说明书惯例，下一周期通常减量25%（如300mg→225mg）；具体由主治医生确认。'; }
  else { cond = '中性粒≥1.8 且 血小板≥100'; dose = '血象符合全量标准，可按原方案继续（仍需遵医嘱）。'; }
  return { cond, dose, note: '依据替莫唑胺说明书与STUPP方案通行惯例自动生成，仅供参考，以主治医生意见为准。' };
}
/* 综合分析一条检查记录 */
function analyzeLab(rec) {
  const r = rec.items || {};
  const alerts = [];
  for (const rule of RULES) { try { if (rule.test(r)) alerts.push({ level: rule.level, title: rule.title, advice: rule.advice }); } catch (_) { } }
  /* 跨记录联动：发热时查7天内血象 */
  if (r.TEMP != null && r.TEMP >= 37.5 && r.NEUT == null) {
    const t0 = addDays(rec.date, -7);
    const recent = S.labs.filter(x => x.id !== rec.id && x.date <= rec.date && x.date >= t0 && x.items && x.items.NEUT != null).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (recent && recent.items.NEUT < 1.0) alerts.push({ level: 'danger', title: '⚠️ 急症警报：发热+近期白细胞低下', advice: '本次体温≥37.5℃，且' + fmtDay(recent.date) + '的血常规中性粒细胞仅' + recent.items.NEUT + '×10⁹/L。请按"发热性中性粒细胞减少"对待，立即就医查血常规，告知医生正在化疗。' });
  }
  /* 趋势提醒 */
  const prev = S.labs.filter(x => x.id !== rec.id && x.date <= rec.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  const trend = [];
  if (prev && prev.items) {
    for (const k of ['NEUT', 'PLT', 'HGB']) {
      const a = r[k], b = prev.items[k];
      if (isFinite(a) && isFinite(b) && b > 0 && (b - a) / b > 0.25) trend.push(REF[k].name + ' ' + b + '→' + a);
    }
  }
  if (trend.length) alerts.push({ level: 'info', title: '趋势提醒：较上次明显下降', advice: trend.join('、') + '（较' + fmtDay(prev.date) + '下降超25%）。化疗药物骨髓抑制常在给药后1~3周最低，注意按医嘱复查血常规。' });
  return { alerts, tmz: tmzGuidance(r) };
}

/* ---------- 预设数据 ---------- */
const PHASE_PRESETS = [
  { name: '术前检查期', color: '#0891b2' }, { name: '手术及住院期', color: '#dc2626' },
  { name: '放疗同步化疗期（STUPP）', color: '#7c3aed' }, { name: '化疗间歇期', color: '#65a30d' },
  { name: '辅助化疗·第1周期', color: '#2563eb' }, { name: '辅助化疗·第2周期', color: '#0ea5e9' },
  { name: '辅助化疗·第3周期', color: '#6366f1' }, { name: '定期随访期', color: '#16a34a' },
  { name: '靶向/电场治疗期', color: '#d97706' }, { name: '安宁舒缓期', color: '#6b7280' }
];
const TIMELINE_TYPES = [
  { v: '门诊', c: 't-out' }, { v: '住院', c: 't-in' }, { v: '手术', c: 't-op' }, { v: '放疗', c: 't-rt' },
  { v: '化疗', c: 't-ct' }, { v: '复查', c: 't-fu' }, { v: '影像(MRI/CT)', c: 't-im' }, { v: '其他', c: 't-ot' }
];
function typeTagClass(v) { const t = TIMELINE_TYPES.find(x => x.v === v); return t ? t.c : 't-ot'; }
/* ---------- 标签（分类）字典 ----------
   统一在「我的 → 标签管理」（js/modules/tags.js）维护。两种引用方式：
   · mode='id'   记录里存标签 id（药品标签）→ 改名自动同步，删除后该记录降为"未分类"
   · mode='name' 记录里存标签名（花费/子费用/资料/检查类型/备忘分组）→ 改名级联改写记录；
                 删除前必须没有记录在用，避免把已有记录的分类弄丢
   下面只提供"首次初始化"的默认名；用户可自由增改，清空后不会被重建。 */
const DEFAULT_COST_CATS = ['治疗费', '手术费', '放射治疗费', '化疗药费', '药品费', '检查检验费', '床位费', '护工费', '医材耗材费', '餐食费', '营养保健品', '交通食宿', '康复护理', '其他'];
const DEFAULT_SUB_CATS = ['护工费', '护理费', '餐食费', '交通费', '耗材费', '营养品', '陪护用品', '其他'];
const DEFAULT_FILE_KINDS = ['病历', '检查报告', '影像资料', '出院小结', '发票收据', '证件', '其他'];
const DEFAULT_LAB_TYPES = ['血常规', '肝肾功能', '体征', '其他'];
const DEFAULT_MEMO_GROUPS = ['医疗', '费用报销', '生活照护', '证件资料'];
/* 各类标签的注册表：key=状态字段名，mode=引用方式，users()=会用到该标签的记录集合 */
const TAG_KINDS = [
  { key: 'medTags', name: '药品标签', icon: '💊', mode: 'id', users: () => S.meds, field: 'tagId',
    purpose: '给药品分类（如化疗药物 / 癫痫药物 / 鸡尾酒-保健品），药品列表可按标签筛选。', placeholder: '如：靶向药' },
  { key: 'costCats', name: '花费分类', icon: '💰', mode: 'name', users: () => S.costs, field: 'cat',
    purpose: '花费台账的分类，同时用于按分类统计与报销导出。', placeholder: '如：中医治疗费' },
  { key: 'subCats', name: '子费用类型', icon: '🧮', mode: 'name', users: () => S.costs.flatMap(c => c.sub || []), field: 'cat',
    purpose: '一笔大花费拆成多笔子费用时用的类型（护工费按周、餐食费、耗材费等）。', placeholder: '如：康复器具' },
  { key: 'fileKinds', name: '资料库分类', icon: '📁', mode: 'name', users: () => S.files, field: 'kind',
    purpose: '病历、检查报告、发票、证件等资料的归档分类。', placeholder: '如：基因检测报告' },
  { key: 'labTypes', name: '检查记录类型', icon: '🩸', mode: 'name', users: () => S.labs, field: 'type',
    purpose: '检查记录的类型标签（血常规、肝肾功能、体征…）。', placeholder: '如：凝血功能' },
  { key: 'memoGroups', name: '备忘分组', icon: '📝', mode: 'name', users: () => S.memos, field: 'group',
    purpose: '备忘录的分组建议清单（备忘分组仍可自由手填，这里只维护常用项）。', placeholder: '如：康复训练' }
];
function TAG_KIND(key) { return TAG_KINDS.find(k => k.key === key) || null; }
function tagList(key) { return S[key] || []; }
function tagNames(key) { return (S[key] || []).map(t => t.name); }
function tagUsageCount(key, t) {
  const k = TAG_KIND(key);
  if (!k) return 0;
  const v = k.mode === 'id' ? t.id : t.name;
  return k.users().filter(r => (r[k.field] || '') === v).length;
}
/* 改名：id 模式无需级联；name 模式把已用该名的记录一并改写 */
function renameTag(key, t, name) {
  const k = TAG_KIND(key);
  if (!k) return 0;
  const old = t.name;
  t.name = name;
  if (k.mode !== 'name') return 0;
  let n = 0;
  k.users().forEach(r => { if ((r[k.field] || '') === old) { r[k.field] = name; n++; } });
  return n;
}
function ensureTagDicts() {
  /* 药品标签（V1.7 起） */
  if (!Array.isArray(S.medTags)) S.medTags = DEFAULT_MED_TAGS.map(t => ({ ...t }));
  /* 其余为名称型字典，id 仅内部用，按 key+序号生成即可 */
  const defs = { costCats: DEFAULT_COST_CATS, subCats: DEFAULT_SUB_CATS, fileKinds: DEFAULT_FILE_KINDS, labTypes: DEFAULT_LAB_TYPES, memoGroups: DEFAULT_MEMO_GROUPS };
  for (const key in defs) {
    if (!Array.isArray(S[key])) S[key] = defs[key].map((n, i) => ({ id: key + '-' + i, name: n }));
  }
}
/* 下拉选项：字典项 + （编辑旧记录时）把当前值补进来，避免历史值在改名/删除后"消失" */
function tagOptions(key, cur) {
  const list = tagNames(key).slice();
  if (cur && !list.includes(cur)) list.unshift(cur);
  return list;
}
/* 住院/门诊分项分类 → 花费台账分类（对齐名直接沿用，旧名/拆分名做映射） */
function tlCatToCostCat(cat) {
  if (tagNames('costCats').includes(cat)) return cat;
  return ({ '住院用药': '药品费', '出院带药': '药品费', '化验费': '检查检验费', '检查费': '检查检验费', '材料耗材费': '医材耗材费', '护理费': '康复护理', '输血费': '治疗费' })[cat] || '治疗费';
}
/* 住院/门诊费用分项分类（与花费台账分类对齐，保留药费/化验检查拆分） 与 关键资料类型。
   这两组是「住院/门诊」表单内的细分选项，不属于用户自定义标签体系，故保留为常量。 */
const TL_COST_CATS = ['床位费', '住院用药', '出院带药', '药品费', '手术费', '治疗费', '放射治疗费', '化疗药费', '化验费', '检查费', '医材耗材费', '餐食费', '护理费', '护工费', '输血费', '营养保健品', '交通食宿', '康复护理', '其他'];
const TL_DOC_KINDS = ['发票', '病历/出院小结', '诊断证明', '费用清单', '检查报告', '其他'];
/* 药品标签（分类）字典：在「我的 → 标签管理 → 药品标签」维护；药品通过 tagId 引用，改名自动同步 */
const DEFAULT_MED_TAGS = [
  { id: 'tg-cocktail-supp', name: '鸡尾酒-保健品' },
  { id: 'tg-cocktail-drug', name: '鸡尾酒-药品' },
  { id: 'tg-chemo', name: '化疗药物' },
  { id: 'tg-chronic', name: '基础病药物' },
  { id: 'tg-aux', name: '辅助治疗药物' },
  { id: 'tg-anti-ep', name: '癫痫药物' }
];
const MED_PRESETS = [
  { name: '替莫唑胺（化疗药）', note: '三种模式可选：标准5+23周期 / 每日小剂量连续 / 7+7（服7休7），添加后在"用法/周期模式"中切换；睡前空腹服', cycle: true, times: '21:00', tag: 'tg-chemo' },
  { name: '左乙拉西坦（抗癫痫）', note: '每日固定时间，不可漏服、不可骤停', times: '08:00,20:00', tag: 'tg-anti-ep' },
  { name: '丙戊酸钠（抗癫痫）', note: '遵医嘱定时服用，不可骤停；注意复查血药浓度与肝功能', times: '08:00,20:00', tag: 'tg-anti-ep' },
  { name: '西咪替丁（护胃）', note: '护胃（H2受体拮抗剂）；常与激素等对胃有刺激的药物配合使用，具体遵医嘱', times: '08:00,20:00', tag: 'tg-aux' },
  { name: '昂丹司琼（止吐）', note: '化疗前后按医嘱使用', times: '08:00,20:00', tag: 'tg-aux' },
  { name: '利可君（升白）', note: '白细胞低下时按医嘱服用', times: '08:00,20:00', tag: 'tg-aux' },
  { name: '马来酸阿伐曲泊帕片（升血小板）', note: '升血小板（TPO受体激动剂）；血小板低下时按医嘱服用，通常与食物同服', times: '08:00', tag: 'tg-aux' },
  { name: '乳果糖口服液（通便）', note: '防治便秘（激素/止吐药期间常见）；早餐时服用，按效果调整剂量', times: '08:00', tag: 'tg-aux' },
  { name: '甘露醇（脱水降颅压）', note: '按医嘱使用，注意补液', times: '', tag: 'tg-aux' },
  { name: '多糖蛋白/营养补充', note: '营养支持', times: '08:00', tag: 'tg-cocktail-supp' }
];
const SYMPTOM_PRESETS = [
  { id: 'epilepsy', name: '癫痫发作', icon: '⚡', fields: [{ key: 'duration', label: '持续时间（分钟）', type: 'number', hint: '>5分钟或连续发作未清醒 → 立即拨打120' }, { key: 'form', label: '发作形式', type: 'select', options: ['全身大发作', '局部抽搐', '愣神/失神', '其他'] }, { key: 'trigger', label: '可能的诱因', type: 'text' }, { key: 'handle', label: '处理方式', type: 'select', options: ['自行缓解（指南：单次短发作不需紧急用药）', '服用日常抗癫痫药', '使用备用急救药（地西泮鼻喷/咪达唑仑口腔膜，遵医嘱）', '呼叫120', '送医', '其他'] }, { key: 'after', label: '发作后状态', type: 'text', placeholder: '如：昏睡1小时，醒后意识清楚' }] },
  { id: 'hemiplegia', name: '偏瘫/无力', icon: '💪', fields: [{ key: 'side', label: '部位', type: 'select', options: ['左侧上肢', '左侧下肢', '左侧上下肢', '右侧上肢', '右侧下肢', '右侧上下肢', '面部', '其他'] }, { key: 'strength', label: '肌力分级', type: 'select', options: ['0级 完全瘫痪', '1级 可见肌肉收缩', '2级 可平移', '3级 可抬起', '4级 可对抗阻力', '5级 正常'] }, { key: 'change', label: '与之前对比', type: 'select', options: ['加重', '相仿', '好转'] }] },
  { id: 'delirium', name: '谵妄/意识模糊', icon: '🌫️', fields: [{ key: 'duration', label: '持续/时段', type: 'text', placeholder: '如：夜间明显' }, { key: 'sign', label: '具体表现', type: 'textarea' }, { key: 'trigger', label: '可能诱因', type: 'text', placeholder: '感染/便秘/疼痛/药物/环境改变' }, { key: 'handle', label: '处理', type: 'text' }] },
  { id: 'headache', name: '头痛', icon: '🤕', fields: [{ key: 'pos', label: '部位', type: 'text' }, { key: 'vas', label: '疼痛评分（0无痛~10最难忍）', type: 'number' }, { key: 'accomp', label: '伴随症状', type: 'text', placeholder: '呕吐/视物模糊/发热' }, { key: 'med', label: '使用的药物', type: 'text', hint: '避免布洛芬等（化疗期伤肾伤血小板），常用对乙酰氨基酚，请遵医嘱' }] },
  { id: 'vomit', name: '呕吐', icon: '🤮', fields: [{ key: 'times', label: '次数', type: 'number' }, { key: 'jet', label: '是否喷射状', type: 'switch' }, { key: 'med', label: '用药', type: 'text' }] },
  { id: 'fever', name: '发热', icon: '🌡️', fields: [{ key: 'temp', label: '最高体温（℃）', type: 'number' }, { key: 'handle', label: '处理', type: 'text' }] },
  { id: 'insomnia', name: '失眠', icon: '🌙', fields: [{ key: 'sleepat', label: '入睡时间', type: 'time' }, { key: 'wake', label: '夜醒次数', type: 'number' }] },
  { id: 'appetite', name: '食欲差', icon: '🍚', fields: [{ key: 'intake', label: '进食情况', type: 'text', placeholder: '如：只吃半碗粥' }] },
  { id: 'constipation', name: '便秘', icon: '🚽', fields: [{ key: 'days', label: '未排便天数', type: 'number' }, { key: 'med', label: '用药（乳果糖等）', type: 'text' }] },
  { id: 'diarrhea', name: '腹泻', icon: '💧', fields: [{ key: 'times', label: '每日次数', type: 'number' }, { key: 'shape', label: '性状', type: 'text' }] },
  { id: 'fall', name: '跌倒/外伤', icon: '🩹', fields: [{ key: 'pos', label: '受伤部位', type: 'text' }, { key: 'handle', label: '处理', type: 'textarea' }] },
  { id: 'mood', name: '情绪低落/烦躁', icon: '😔', fields: [{ key: 'sign', label: '表现', type: 'textarea' }] },
  { id: 'neuro', name: '视力/言语/步态异常', icon: '👁️', fields: [{ key: 'kind', label: '类型', type: 'select', options: ['视物模糊', '复视', '言语不清', '找词困难', '走路不稳', '其他'] }, { key: 'sign', label: '具体表现', type: 'text' }] },
  { id: 'other', name: '其他症状', icon: '✍️', fields: [] }
];
const DEFAULT_SCHEDULE = [
  { id: 'sc1', icon: '☀️', time: '07:00', title: '起床洗漱，测体温血压', on: true },
  { id: 'sc2', icon: '🍚', time: '07:30', title: '吃早餐（要吃降压药先吃药）', on: true },
  { id: 'sc3', icon: '💊', time: '08:00', title: '早晨的药', on: true },
  { id: 'sc4', icon: '🚶', time: '10:00', title: '散步/活动20分钟', on: true },
  { id: 'sc5', icon: '🍚', time: '12:00', title: '吃午餐', on: true },
  { id: 'sc6', icon: '😴', time: '13:00', title: '午休', on: true },
  { id: 'sc7', icon: '🍎', time: '15:00', title: '加餐、喝水、做康复小练习', on: true },
  { id: 'sc8', icon: '🍚', time: '18:00', title: '吃晚餐', on: true },
  { id: 'sc9', icon: '💊', time: '20:00', title: '晚上的药', on: true },
  { id: 'sc10', icon: '🌙', time: '21:30', title: '洗漱，准备睡觉', on: true },
  { id: 'sc11', icon: '🛏️', time: '22:00', title: '上床睡觉', on: true }
];
const DEFAULT_SOOTHING = [
  '我很安全，家人就在身边。', '今天已经做得很好了。', '慢慢呼吸，一切都会好起来。',
  '医生和护士都会帮助我。', '我记得家人的名字，他们都很爱我。', '不着急，一件一件慢慢做。',
  '现在的难受会过去的。', '我按时吃药，身体在慢慢恢复。'
];
function ensureDefaults() {
  if (!S.schedule || !S.schedule.length) S.schedule = JSON.parse(JSON.stringify(DEFAULT_SCHEDULE));
  ensureTagDicts(); /* 各模块标签（分类）字典：老备份/老版本无该字段时补默认项，用户清空不重建 */
  if (!S.soothing || !S.soothing.length) S.soothing = DEFAULT_SOOTHING.slice();
  if (!S.memory) S.memory = { identity: {}, items: [] };
  if (!S.knowledge) S.knowledge = { custom: [] };
  if (!S.checkins) S.checkins = {};
  if (!S.settings) S.settings = { bigFont: false };
  if (S.settings.bigFont) document.body.classList.add('big');
}

/* ---------- 内置知识库（依据药品说明书、STUPP方案通行实践与病友社群经验整理） ---------- */
const KB_ARTICLES = [
  { id: 'kb1', emoji: '🗺️', title: '治疗全流程一览（我们在哪一步）', body: '<p>胶质瘤的标准治疗路径通常为：</p><ul><li><b>1. 手术</b>：最大安全切除，获得病理与分子检测结果。</li><li><b>2. 等待恢复</b>：术后2~6周伤口愈合、体力恢复。</li><li><b>3. 放疗同步化疗（STUPP方案）</b>：放疗约6周（每周5天），同时每天服用替莫唑胺。</li><li><b>4. 辅助化疗</b>：休息约4周后开始，替莫唑胺每28天一个周期（服5天停23天），一般6个周期或更多。</li><li><b>5. 定期随访</b>：每2~4个周期或每3个月复查增强MRI。</li></ul><p>分子指标（IDH、MGMT、1p/19q）会影响方案与预后，可在"我的→患者档案"记录分子分型。</p>' },
  { id: 'kb2', emoji: '🩸', title: '血象监测要点与化疗减量/停药标准', body: '<p>化疗最常见副作用是骨髓抑制（白细胞、血小板下降），通常在给药后1~3周最低，因此<b>每个周期第14天前后（中期）建议查一次血常规</b>，下一周期开始前必须复查。</p><table><tr><th>血象</th><th>通行处理（仅供参考）</th></tr><tr><td>中性粒≥1.5 且 血小板≥100</td><td>可全量继续</td></tr><tr><td>中性粒1.0~1.5 或 血小板75~100</td><td>通常减量25%</td></tr><tr><td>中性粒<1.0 或 血小板<50</td><td>通常暂停本周期，升白/升板治疗</td></tr></table><p>⚠️ 家属行动要点：血象差时防感染（戴口罩、不吃生冷）、防出血（软毛牙刷、防磕碰）；<b>发热≥38℃立即就医</b>。</p>' },
  { id: 'kb3', emoji: '💊', title: '替莫唑胺服药须知', body: '<ul><li><b>时间固定</b>：每天同一时间服用，推荐睡前（减少恶心感）。</li><li><b>空腹</b>：餐前至少1小时或餐后至少2小时（空腹吸收更好）。</li><li><b>周期</b>：服5天→停23天→28天一个周期。家属在日历上标出"服药日"最稳妥，本工具用药模块可直接设置。</li><li><b>止吐</b>：按医嘱在服药前30分钟服用止吐药。</li><li><b>漏服</b>：如已呕吐或漏服，<b>不要补服双倍</b>，联系医生。</li><li><b>保存</b>：常温避光，放在儿童接触不到处。</li></ul>' },
  { id: 'kb4', emoji: '⚡', title: '抗癫痫药注意（依据dGRE指南2025）', body: '<p>依据《弥漫性胶质瘤相关癫痫诊疗指南（2025更新）》要点整理：</p><ul><li><b>首选药物</b>：左乙拉西坦、拉考沙胺（一线单药，相互作用少）；备选布瓦西坦、丙戊酸。它们都是非肝酶诱导型，较少干扰化疗药代谢，适合胶质瘤患者。</li><li><b>慎用肝酶诱导型药物</b>（如卡马西平、奥卡西平）——可能加速化疗药代谢、影响抗肿瘤疗效；换药请与医生讨论。</li><li><b>不可骤停</b>：突然停药可诱发癫痫持续状态；漏服不要补服双倍。</li><li><b>减停时机</b>：减药前常规做视频脑电图，由医生综合评估。参考时间线：术前无发作、术后预防用药且一直无发作者，术后14天内可减停；术后出现过发作的，无发作3~12个月后经评估酌情减停。</li><li><b>重要</b>：胶质母细胞瘤（GBM）相关癫痫，指南不推荐停药。</li><li><b>急救药</b>：有丛集性发作史等高风险者，应遵医嘱随身配备急救药（如地西泮鼻喷雾剂、咪达唑仑口腔膜剂）。</li></ul>' },
  { id: 'kb5', emoji: '💊', title: '激素（地塞米松）使用须知', body: '<ul><li>用于减轻脑水肿，常引起：食欲亢进、失眠、血糖血压升高、向心性肥胖、情绪波动。</li><li><b>不可自行停药或骤减</b>，减量方案由医生制定，骤减可致病情反跳。</li><li>长期服用建议配合：护胃药、补钾、补钙；低盐饮食，监测血糖血压。</li><li>注意防感染，皮肤伤口愈合变慢；清晨一次服药更符合生理节律。</li></ul>' },
  { id: 'kb6', emoji: '☢️', title: '放疗期间护理', body: '<ul><li><b>皮肤</b>：照射区避免抓挠、暴晒，穿宽松纯棉衣物，洗护用温水，医生批准前勿涂护肤品。</li><li><b>头发</b>：照射区会脱发，放疗结束后多数会重新长出。</li><li><b>疲劳</b>：最常见，越到后期越明显，安排午休、量力活动。</li><li><b>头皮/脑水肿</b>：遵医嘱使用激素与脱水药。</li><li>同步服替莫唑胺期间，血象监测按化疗要求执行。</li></ul>' },
  { id: 'kb7', emoji: '🥣', title: '化疗期饮食与营养', body: '<ul><li><b>少食多餐</b>：每日5~6餐，恶心时清淡干食（苏打饼干、烤馒头片）。</li><li><b>高蛋白</b>：鸡蛋、牛奶、瘦肉、鱼虾、豆制品，每餐都要有。</li><li><b>白细胞低时</b>：食物彻底做熟，不吃生冷（刺身、凉拌菜、隔夜菜），水果选可去皮的。</li><li><b>口腔炎</b>：软食、温凉，用软毛牙刷+淡盐水漱口。</li><li>体重是硬指标：每周固定时间称重记录（本工具体征录入有体重项），1个月掉超过5%要告诉医生。</li></ul>' },
  { id: 'kb8', emoji: '🩻', title: '复查与影像（MRI）安排', body: '<ul><li>常用复查：增强头颅MRI（含T1增强、T2、FLAIR），一般术后24~72小时内有基线MRI，之后每2~6周（放化疗期间）或每2~3个月（随访期）一次，遵医嘱。</li><li><b>把每次光盘/胶片/报告全部保存</b>（本工具资料库可拍照存档），复查时带给医生对比。</li><li>复查前确认：是否需空腹、体内有无植入物（起搏器等需告知）、能否增强（造影剂过敏史）。</li><li>"假性进展"：放化疗结束后3~6个月内MRI增强灶变大不一定是复发，可能是一过性反应，医生会结合MRS/PET等判断，不必过度恐慌。</li></ul>' },
  { id: 'kb9', emoji: '🆘', title: '居家癫痫应对（依据dGRE指南2025）', body: '<p><b>单次发作、2分钟内自行缓解</b>：指南不推荐紧急用药，做好安全防护即可——侧卧、松开领口、移开桌角等尖锐物品；<b>不要</b>往嘴里塞任何东西、<b>不要</b>用力按压肢体；记录发作时间和表现，就诊时给医生看。</p><p><b>持续性/丛集性发作</b>：按医嘱及时使用备用的苯二氮䓬类急救药（如地西泮鼻喷雾剂、咪达唑仑口腔膜剂）；发展为癫痫持续状态按专科急症处理。</p><p><b>立即拨打120的红线</b>：发作超过5分钟；或反复发作、意识不清；发作中受伤/呛水。</p><p><b>术后远期新发发作</b>：要警惕肿瘤复发，建议尽早就诊做多学科评估，并把发作记录（本工具症状模块可记）带给医生。</p>' },
  { id: 'kb10', emoji: '🛋️', title: '居家安全与康复', body: '<ul><li><b>防跌倒</b>：夜灯常亮、浴室防滑垫+扶手、地面无杂物电线、穿防滑拖鞋。</li><li><b>禁忌</b>：治疗期间禁止驾驶、禁止游泳/高处作业/单独洗澡时锁门。</li><li><b>认知康复</b>：读报读药盒、算账、拼图、写日记，每天15~30分钟，从简单开始。</li><li><b>肢体康复</b>：偏瘫者遵康复科方案，家属协助时"能自己做的不代劳"。</li><li>性格/情绪变化是疾病一部分，家人多包容，必要时求助心理科。</li></ul>' },
  { id: 'kb11', emoji: '🚨', title: '危险信号：出现这些立即就医', body: '<ul><li>新发剧烈头痛，或头痛突然加重伴喷射状呕吐。</li><li>癫痫发作>5分钟、连续发作、发作后长时间不清醒。</li><li>意识模糊、叫不醒、说胡话（谵妄）。</li><li>一侧肢体无力突然加重、走路明显偏斜。</li><li>体温≥38℃（尤其正在化疗）。</li><li>伤口红肿渗液、发热伴寒战。</li><li>皮肤大片瘀斑、牙龈出血不止、黑便（血小板低）。</li></ul><p>就医时带上：本工具"记忆守护"应急卡 + 正在服用的药物清单 + 最近血检报告。</p>' },
  { id: 'kb12', emoji: '💬', title: '就诊沟通技巧与问题清单', body: '<ul><li><b>提前写问题清单</b>（本工具备忘录可记），按重要性排序，门诊时间有限先问最重要的。</li><li>复诊必带：MRI胶片+报告、最近血常规/生化单、用药清单、症状记录。</li><li>关键问题模板：下一步方案是什么？目标（治好/控制）？副作用怎么预防和应对？什么时候必须联系你们？下次复查时间和项目？</li><li>可申请复印病历、病理切片会诊；重要谈话可请求再次解释或录音（告知医生）。</li><li>异地就医：提前办理医保异地备案，问清门诊特殊病种/大病医保申请流程。</li></ul>' },
  { id: 'kb13', emoji: '📖', title: '常用术语词典', body: '<table><tr><th>术语</th><th>通俗解释</th></tr><tr><td>IDH突变/野生型</td><td>分子检测结果，突变型通常生长较慢、预后较好</td></tr><tr><td>MGMT启动子甲基化</td><td>阳性者对替莫唑胺化疗通常更敏感</td></tr><tr><td>1p/19q共缺失</td><td>少突胶质细胞瘤特征，提示化疗敏感</td></tr><tr><td>KPS评分</td><td>体能状态0~100分，医生据它判断能否耐受治疗</td></tr><tr><td>PFS / OS</td><td>无进展生存期 / 总生存期</td></tr><tr><td>假性进展</td><td>治疗后MRI"变大"但并非肿瘤生长</td></tr><tr><td>脑水肿</td><td>瘤周"积水"，用激素和脱水药控制</td></tr></table>' },
  { id: 'kb14', emoji: '🤝', title: '照护者自我关怀（写给家属）', body: '<ul><li>你也需要休息：轮换照护、请护工不是失职，倒下的照护者是家庭二次灾难。</li><li>允许自己有情绪：焦虑、愤怒、委屈都是正常反应，找病友群/朋友倾诉。</li><li>把"管钱管纸"系统化：本工具花费台账+资料库替你记忆，报销理赔时按阶段导出即可。</li><li>不要独自做重大医疗决定：拉上另一位家人一起听医生的谈话。</li><li>微光同行病友群：你不是一个人在战斗。胶友互助，彼此照亮。</li></ul>' },
  { id: 'kb15', emoji: '📋', title: '化疗症状应对速查（骨髓抑制·肝损）', body: '<p>对照"化疗症状应对"思维导图整理；检查记录详情页会按数值自动生成分级应对卡。</p><p><b>🩸 白细胞/中性粒细胞减少</b></p><ul><li><b>轻度（中性粒1.0~1.5）</b>：口服升白药（利可君、鲨肝醇、维生素B4）；防感染；周期中期复查。</li><li><b>中度（0.5~1.0）</b>：通常需升白针（G-CSF），化疗暂停；1~2天内联系医生，3~5天复查。</li><li><b>重度（&lt;0.5）</b>：粒细胞缺乏，常需住院抗感染+升白；发热≥38℃直接急诊。</li></ul><p><b>🛡️ 血小板减少</b></p><ul><li><b>轻度（75~100）</b>：观察+防出血，1~2周复查。</li><li><b>中度（50~75）</b>：促血小板生成药（阿伐曲泊帕/TPO/白介素-11），化疗暂停；尽快联系医生。</li><li><b>重度（&lt;50）</b>：就医评估输注血小板；绝对防出血、防便秘。</li></ul><p><b>❤️ 贫血</b></p><ul><li><b>轻度（90~115）</b>：营养为主（红肉/动物肝脏/维C）。</li><li><b>中度（70~90）</b>：就诊评估EPO，按缺乏补铁/叶酸/B12。</li><li><b>重度（&lt;70）</b>：就医评估输血。</li></ul><p><b>🫀 肝损伤</b></p><ul><li><b>轻度（转氨酶50~80）</b>：口服保肝（多烯磷脂酰胆碱等），2周复查。</li><li><b>中度（80~120）</b>：口服保肝（甘草酸二铵、双环醇等），化疗或需调整。</li><li><b>明显（≥120或伴胆红素升高）</b>：暂停化疗+静脉保肝（异甘草酸镁/还原型谷胱甘肽），尽快就诊排查。</li></ul><p>⚠️ 本表仅供照护参考，具体用药品种与剂量必须由主治医生决定。若您手上有"JZL思维导图"原版内容，可在知识页"粘贴导入"沉淀为病友群专属知识。</p>' }
];

/* ---------- 示例数据 ---------- */
function sampleData() {
  const t = todayStr();
  const d = n => addDays(t, -n);
  const st = defaultState();
  st.initialized = true;
  st.patient = { name: '陈建国', gender: '男', birth: '1964-02-18', phone: '', diagnosis: '右侧颞叶胶质母细胞瘤（GBM，WHO 4级）', molecular: 'IDH野生型，MGMT启动子甲基化阳性', surgeryDate: d(120), allergy: '青霉素', chronic: '高血压（氨氯地平控制中）', note: '' };
  st.phases = [
    { id: uid(), name: '术前检查期', start: d(125), end: d(121), color: '#0891b2', notes: '' },
    { id: uid(), name: '手术及住院期', start: d(120), end: d(105), color: '#dc2626', notes: '肿瘤次全切除，术后ICU 2天' },
    { id: uid(), name: '放疗同步化疗期（STUPP）', start: d(90), end: d(45), color: '#7c3aed', notes: '放疗30次+替莫唑胺每日75mg/m²' },
    { id: 'ph-a1', name: '辅助化疗·第1周期', start: d(44), end: d(17), color: '#2563eb', notes: '替莫唑胺340mg d1-5' },
    { id: 'ph-a2', name: '辅助化疗·第2周期', start: d(16), end: '', color: '#0ea5e9', notes: '周期第14天血常规：ANC 1.4，医生嘱减量25%待下周期' },
    { id: uid(), name: '定期随访期', start: addDays(t, 12), end: '', color: '#16a34a', notes: '' }
  ];
  const pid = n => st.phases[n].id;
  st.labs = [
    { id: uid(), date: d(2), time: '09:30', type: '血常规', items: { WBC: 3.2, NEUT: 1.4, LYM: 1.3, RBC: 4.0, HGB: 112, PLT: 118 }, note: '', phaseId: pid(4), source: 'ocr', images: [] },
    { id: uid(), date: d(9), time: '10:00', type: '血常规', items: { WBC: 4.1, NEUT: 2.0, LYM: 1.5, HGB: 118, PLT: 156 }, note: '', phaseId: pid(4), source: 'manual', images: [] },
    { id: uid(), date: d(16), time: '14:20', type: '肝肾功能', items: { ALT: 66, AST: 58, TBIL: 15.2, ALB: 38.5, CREA: 78, GLU: 5.6, K: 3.8 }, note: '化疗第1周期结束复查', phaseId: pid(3), source: 'manual', images: [] },
    { id: uid(), date: d(30), time: '09:00', type: '血常规+体征', items: { WBC: 6.2, NEUT: 3.4, HGB: 126, PLT: 230, TEMP: 37.6, BP_SYS: 138, BP_DIA: 86 }, note: '低热，多喝水后消退', phaseId: pid(2), source: 'ocr', images: [] },
    { id: uid(), date: d(44), time: '10:30', type: '血常规', items: { WBC: 7.0, NEUT: 4.2, HGB: 130, PLT: 260, ALT: 38 }, note: '放疗结束，血象正常', phaseId: pid(2), source: 'manual', images: [] },
    { id: uid(), date: d(1), time: '08:10', type: '体征', items: { TEMP: 36.8, BP_SYS: 132, BP_DIA: 84, HR: 76, WT: 62.5 }, note: '', phaseId: '', source: 'manual', images: [] }
  ];
  st.meds = [
    { id: 'md-tmz', name: '替莫唑胺胶囊', dose: '100mg', times: ['21:00'], cycle: { mode: '5-23', on: 5, off: 23, start: d(16) }, purpose: '辅助化疗（本周期经医生确认维持原量）', active: true, note: '睡前空腹服，前后1小时不进食', tagId: 'tg-chemo' },
    { id: 'md-lev', name: '左乙拉西坦片', dose: '0.5g', times: ['08:00', '20:00'], cycle: null, purpose: '预防癫痫', active: true, note: '不可漏服、不可骤停', tagId: 'tg-anti-ep' },
    { id: 'md-dex', name: '地塞米松片', dose: '0.75mg', times: ['08:00'], cycle: null, purpose: '减轻脑水肿', active: true, note: '晨服，遵医嘱减量，配合护胃药', tagId: 'tg-aux' }
  ];
  st.medLogs = [
    { id: uid(), medId: 'md-lev', date: d(1), time: '08:00', status: 'taken' }, { id: uid(), medId: 'md-lev', date: d(1), time: '20:00', status: 'taken' },
    { id: uid(), medId: 'md-dex', date: d(1), time: '08:00', status: 'taken' }, { id: uid(), medId: 'md-tmz', date: d(16), time: '21:00', status: 'taken' }
  ];
  st.symptoms = [
    { id: uid(), type: 'headache', date: d(5), time: '15:00', sev: 3, data: { pos: '右侧颞部', vas: '4', accomp: '下午明显', med: '对乙酰氨基酚1片' }, desc: '胀痛，休息后减轻', action: '服药+卧床休息1小时', phaseId: pid(4), recovery: [{ date: d(4), note: '次日起未再痛' }], resolved: true, images: [] },
    { id: uid(), type: 'epilepsy', date: d(20), time: '05:40', sev: 5, data: { duration: '2', form: '全身大发作', trigger: '凌晨睡眠中', handle: '呼叫120', after: '昏睡2小时，醒后意识清楚但乏力' }, desc: '家属发现四肢抽搐、呼之不应，立即侧卧并计时', action: '120送急诊，查头颅CT未见出血，电解质正常，调整左乙拉西坦剂量', phaseId: pid(3), recovery: [{ date: d(17), note: '未再发作，复查脑电轻度异常，医生维持现剂量' }], resolved: true, images: [] },
    { id: uid(), type: 'appetite', date: d(7), time: '12:30', sev: 2, data: { intake: '每餐半碗粥' }, desc: '化疗后胃口差', action: '少食多餐+营养粉', phaseId: pid(4), recovery: [{ date: d(3), note: '食欲基本恢复' }], resolved: true, images: [] },
    { id: uid(), type: 'insomnia', date: d(1), time: '23:00', sev: 2, data: { sleepat: '01:30', wake: '2' }, desc: '激素影响睡眠', action: '调整地塞米松服药时间问诊中', phaseId: '', recovery: [], resolved: false, images: [] }
  ];
  st.timeline = [
    { id: 'tl-sx', type: '手术', title: '右颞叶肿瘤切除术', date: d(120), endDate: d(105), hospital: '省人民医院', dept: '神经外科', doctor: '王主任', content: '全身麻醉下行显微镜下肿瘤次全切除，术后转入ICU监护2天，病理示：胶质母细胞瘤（WHO 4级）。', phaseId: pid(1), images: [], ocrText: '', costTotal: 118000, costSelf: 13200, costLinked: '', costItems: [
      { id: uid(), cat: '住院用药', name: '替莫唑胺（全自费）', amount: 6800, self: true, note: '自费用药', cid: '' },
      { id: uid(), cat: '材料耗材费', name: '可吸收缝合线等', amount: 3600, self: true, note: '部分自费', cid: '' }
    ], docs: [] },
    { id: uid(), type: '门诊', title: '病理与分子检测结果解读', date: d(95), endDate: '', hospital: '省人民医院', dept: '神经外科', doctor: '王主任', content: 'IDH野生型，MGMT启动子甲基化阳性。定方案：STUPP（放疗同步替莫唑胺）。', phaseId: pid(1), images: [], ocrText: '' },
    { id: uid(), type: '放疗', title: '放疗开始（同步替莫唑胺）', date: d(90), endDate: '', hospital: '省人民医院', dept: '放疗科', doctor: '李医生', content: '总剂量60Gy/30次，同步替莫唑胺每日75mg/m²。', phaseId: pid(2), images: [], ocrText: '' },
    { id: uid(), type: '化疗', title: '辅助化疗第1周期开始', date: d(44), endDate: d(40), hospital: '', dept: '', doctor: '', content: '替莫唑胺340mg 每日1次×5天，睡前空腹服。', phaseId: pid(3), images: [], ocrText: '' },
    { id: uid(), type: '影像(MRI/CT)', title: '增强头颅MRI复查', date: d(10), endDate: '', hospital: '省人民医院', dept: '', doctor: '', content: '术区强化灶较前相仿，考虑稳定，未见明显新发病灶。已存光盘。', phaseId: pid(4), images: [], ocrText: '' },
    { id: uid(), type: '门诊', title: '门诊随访（化疗第2周期中期）', date: d(2), endDate: '', hospital: '省人民医院', dept: '神经外科', doctor: '王主任', content: '血象ANC 1.4，嘱本周期维持，下周期减量25%；2周后复查血常规。', phaseId: pid(4), images: [], ocrText: '' }
  ];
  st.costs = [
    { id: uid(), date: d(122), cat: '手术费', amount: 85000, phaseId: pid(1), note: '手术及住院综合费用（个人支付部分另计）', images: [], tlId: 'tl-sx', sub: [] },
    { id: uid(), date: d(119), cat: '护工费', amount: 9000, phaseId: pid(1), note: '住院期间护工，多次累计', images: [], tlId: 'tl-sx', sub: [
      { id: uid(), date: d(120), label: '护工费（第1周）', amount: 2100, note: '' },
      { id: uid(), date: d(113), label: '护工费（第2周）', amount: 2100, note: '' },
      { id: uid(), date: d(106), label: '护工费（第3-4周）', amount: 4800, note: '含出院协助' }
    ] },
    { id: uid(), date: d(118), cat: '医材耗材费', amount: 3600, phaseId: pid(1), note: '', images: [] },
    { id: uid(), date: d(90), cat: '放射治疗费', amount: 58000, phaseId: pid(2), note: '30次', images: [] },
    { id: uid(), date: d(44), cat: '化疗药费', amount: 6800, phaseId: pid(3), note: '第1周期替莫唑胺', images: [] },
    { id: uid(), date: d(30), cat: '检查检验费', amount: 2100, phaseId: pid(2), note: '血常规×6+肝功×2', images: [] },
    { id: uid(), date: d(16), cat: '化疗药费', amount: 6800, phaseId: pid(4), note: '第2周期', images: [] },
    { id: uid(), date: d(10), cat: '检查检验费', amount: 1600, phaseId: pid(4), note: '增强MRI', images: [] },
    { id: uid(), date: d(5), cat: '交通食宿', amount: 640, phaseId: pid(4), note: '往返打车+复查日午餐', images: [] },
    { id: uid(), date: d(3), cat: '营养保健品', amount: 380, phaseId: pid(4), note: '蛋白粉2罐', images: [] }
  ];
  st.memos = [
    { id: uid(), date: d(2), title: '下次门诊要问医生的问题', content: '1. 下周期减量25%后效果会不会打折扣？\n2. 什么时候可以恢复散步一小时？\n3. 失眠是不是地塞米松引起的，要不要调整？\n4. 下次MRI什么时候做？', pinned: true, images: [], group: '医疗', repeat: 'none', cycleNum: '', cycleUnit: 'day', ref: null },
    { id: uid(), date: d(8), title: '异地就医备案已办好', content: '在国家医保APP备案成功，直接持社保卡结算。报销比例：住院88%，门诊特殊病种需另申请（材料：诊断证明+病历复印件），下周一去医保局。', pinned: false, images: [], group: '费用报销', repeat: 'none', cycleNum: '', cycleUnit: 'day', ref: null },
    { id: uid(), date: d(5), title: '提交门诊特殊病种报销材料', content: '把这两周的发票和处方复印件交到单位人事/医保局。', pinned: false, images: [], group: '费用报销', repeat: 'cycle', cycleNum: '2', cycleUnit: 'week', ref: null }
  ];
  st.dates = [
    { id: uid(), title: '复查血常规（本周期中期）', date: addDays(t, 5), repeat: 'none', cycleDays: '', note: '早上空腹，挂神经外科王主任号' },
    { id: uid(), title: '增强MRI复查', date: addDays(t, 68), repeat: 'none', cycleDays: '', note: '带既往光盘对比' },
    { id: uid(), title: '父亲生日', date: '1964-02-18', repeat: 'yearly', cycleDays: '', note: '' },
    { id: uid(), title: '医保缴费', date: '2020-01-10', repeat: 'yearly', cycleDays: '', note: '每年1月，别忘了' },
    { id: uid(), title: '下周期化疗预计开始', date: addDays(t, 12), repeat: 'none', cycleDays: '', note: '等血常规结果，医生确认后正式预约' }
  ];
  st.files = [];
  st.memory = {
    identity: { name: '陈建国', birth: '1964-02-18', blood: 'O型', address: 'XX市XX区幸福路12号3单元502', diagnosis: '脑瘤（胶质母细胞瘤），正在化疗', allergy: '青霉素过敏', contactName: '女儿 陈小雨', contactPhone: '138****8888', contactName2: '儿子 陈大伟', contactPhone2: '139****6666', note: '如我迷糊或走失，请联系我女儿；我说话可能不清，请耐心。' },
    items: [
      { id: uid(), title: '存折和银行卡', place: '卧室五斗柜第二层左侧铁盒', note: '密码提示：老房子门牌号' },
      { id: uid(), title: '房产证', place: '书房抽屉蓝色文件袋', note: '' },
      { id: uid(), title: '保险单（重疾+医疗）', place: '书房抽屉蓝色文件袋', note: '重疾险2019年购买，电话95500转人工' },
      { id: uid(), title: '身份证/医保卡', place: '玄关抽屉黑色卡包', note: '' }
    ]
  };
  return st;
}

/* ---------- 家属日常照护贴士池（w=触发场景：always总是/onDose服药期/offDose休药期/lowBlood血象低） ---------- */
const CARE_TIPS = [
  { w: 'onDose', icon: '🌙', t: '今晚服替莫唑胺', x: '睡前空腹服（餐前至少1小时），服药前后1~2小时别吃东西；提前30分钟按医嘱吃止吐药会更舒服。' },
  { w: 'onDose', icon: '🍽️', t: '服药期饮食', x: '少食多餐、清淡高蛋白；恶心时先吃苏打饼干、烤馒头片。白细胞低期间不吃生冷和隔夜菜，水果选可去皮的。' },
  { w: 'offDose', icon: '🩸', t: '休药期别忘复查', x: '化疗药骨髓抑制常在停药后1~3周最低，按医嘱在周期中期（约第14天）复查血常规；添加周期药时可勾选自动提醒。' },
  { w: 'lowBlood', icon: '😷', t: '白细胞低：防感染', x: '戴口罩、勤洗手、少去人多场所；食物彻底做熟；注意口腔清洁。体温≥38℃立即就医。' },
  { w: 'lowBlood', icon: '🛡️', t: '血小板低：防出血', x: '用软毛牙刷、防磕碰跌倒、不抠鼻不用力擤鼻；观察皮肤瘀斑、牙龈出血、黑便，出现即就医。' },
  { w: 'always', icon: '💊', t: '抗癫痫药铁律', x: '每天同一时间服、不可漏服、绝不可自行骤停——漏服是发作复发的最常见诱因。' },
  { w: 'always', icon: '🧠', t: '减停抗癫痫药先做脑电图', x: '想减药先做视频脑电图、听医生的（指南建议）；胶质母细胞瘤相关癫痫不推荐停药。' },
  { w: 'always', icon: '💉', t: '激素（地塞米松）提醒', x: '晨间服，绝不可自行停或骤减；注意护胃、血糖、血压；兴奋睡不着是常见药物反应。' },
  { w: 'always', icon: '⚖️', t: '每周固定称重', x: '每周同一天、同一时间称重并记录。1个月体重下降超过5%，要告诉医生或营养科。' },
  { w: 'always', icon: '🚶', t: '能动的日子动一动', x: '每天散步或活动20分钟（有人陪），防跌倒、防血栓，也改善情绪和睡眠；能自己做的不代劳。' },
  { w: 'always', icon: '💧', t: '便秘要早处理', x: '激素+活动少+止吐药容易便秘：多喝水、多蔬果、规律活动；超过3天未解可用乳果糖并告知医生。' },
  { w: 'always', icon: '🛏️', t: '夜里防跌倒', x: '夜灯常亮、床边放防滑拖鞋；起身"三个30秒"：醒后躺30秒、坐30秒、站30秒再走。' },
  { w: 'always', icon: '📝', t: '复诊前写问题清单', x: '把想问的问题按重要性写下来（备忘录有模板），门诊时间有限，先问最重要的。' },
  { w: 'always', icon: '🩻', t: '影像资料全保存', x: '每次MRI的光盘、胶片、报告全部留存（资料库拍照归档），复查对比全靠它们。' },
  { w: 'always', icon: '🤝', t: '照护者也要休息', x: '轮换照护、该请护工就请，你倒下了是家庭二次灾难；焦虑委屈时来病友群聊聊。' }
];

/* ---------- 急症速查（家属慌乱时的一页式指引） ---------- */
const EMERGENCY_STEPS = [
  { icon: '⚡', t: '癫痫发作', dos: ['保持冷静，掐表计时', '扶住慢慢侧卧，头偏向一侧防呛咳', '移开桌角、暖瓶等硬物，松开衣领', '单次发作2分钟内自行缓解：不需紧急用药，防护+记录即可', '持续/丛集性发作：按医嘱使用备用急救药（地西泮鼻喷雾剂、咪达唑仑口腔膜剂）'], donts: ['不要往嘴里塞任何东西（筷子/手指/药）', '不要用力按压抽动的肢体', '不要掐人中'], call: '发作超过5分钟、或反复发作意识不清、发作中受伤呛水 → 立即拨打120；术后远期新发发作要警惕复发，尽快就诊评估' },
  { icon: '🌡️', t: '发热≥38℃（化疗期）', dos: ['测量并记录体温，多喝温水', '物理降温（温水擦身、退热贴）', '4小时后再测一次并记录'], donts: ['不要自行吃布洛芬/阿司匹林（影响血小板）'], call: '正在化疗期间发热≥38℃ → 按急症处理，立即联系主管医生或去急诊（警惕发热性中性粒细胞减少）' },
  { icon: '🤕', t: '剧烈头痛+喷射状呕吐', dos: ['安静侧卧，头略抬高', '记录发生时间和频次'], donts: ['不要强喂水和药物'], call: '新发剧烈头痛、喷射状呕吐、伴视物模糊或意识变差 → 立即急诊（警惕颅压升高）' },
  { icon: '🌫️', t: '意识模糊/叫不醒', dos: ['大声呼唤并轻拍肩，检查呼吸', '侧卧位保持气道通畅', '记录发现时间和持续时长'], donts: ['不要喂食喂水（可能呛入气道）'], call: '叫不醒、说胡话、抽搐后长时间不清醒 → 立即拨打120' },
  { icon: '🩹', t: '出血倾向（血小板低）', dos: ['小伤口按压止血5~10分钟', '观察皮肤瘀斑、牙龈/鼻腔出血、黑便、血尿'], donts: ['不要热敷出血部位'], call: '出血不止、大片瘀斑、黑便/血尿、剧烈头痛呕吐 → 立即就医' }
];

/* ---------- 模板 ---------- */
const TPL_CLINIC_QUESTIONS = '下次门诊要问的问题：\n1. 目前方案效果如何？下一步是什么？\n2. 副作用怎么预防和应对？\n3. 出现什么情况必须马上联系你们？\n4. 下次复查的时间和项目？\n5. 饮食/活动/用药还有什么要注意？\n（按重要性排序，先问最重要的）';
function tplVisitPrep(title, dstr) {
  return '复查/就诊准备清单（' + (title || '复查') + ' ' + (dstr || '') + '）：\n□ 预约挂号（科室/医生/时间）\n□ 带社保卡、身份证、既往病历\n□ 带既往MRI光盘/胶片/报告（对比用）\n□ 带最近检查报告（可在检查记录页导出CSV）\n□ 带正在服用的药物清单/药盒\n□ 确认是否需要空腹（抽血/增强检查）\n□ 症状记录、想问的问题清单\n□ 陪护安排、交通与住宿\n□ 医保/报销所需材料';
}

/* ============ 化疗症状应对参考（骨髓抑制 / 肝损） ============
   结构对齐病友群"化疗症状应对"思维导图：指标 → 分级 → 用药参考 → 居家照护 → 就医时机。
   依据升白/升板/抗贫血/保肝治疗的通行临床共识整理，仅供照护参考，具体用药由主治医生决定。 */
const CHMO_RESPONSE = [
  {
    id: 'wbc', icon: '🩸', name: '白细胞/中性粒细胞减少',
    applies: r => r.NEUT != null || r.WBC != null,
    val: r => r.NEUT != null ? r.NEUT : r.WBC,
    unit: '×10⁹/L',
    levels: [
      { when: v => v >= 1.5, grade: '正常', tag: 'ok' },
      { when: v => v >= 1.0, grade: '轻度减少', tag: 'info', plan: { meds: '口服升白药常被选用：利可君、鲨肝醇、维生素B4（具体遵医嘱）', care: '防感染：戴口罩、勤洗手、不吃生冷食物；关注体温', see: '暂无需紧急就医，本周期中期（约第14天）复查血常规' } },
      { when: v => v >= 0.5, grade: '中度减少', tag: 'warn', plan: { meds: '通常需升白针（重组人粒细胞集落刺激因子G-CSF，短效/长效），口服升白药辅助；化疗一般需暂停', care: '感染防护升级：少去人多场所、注意口腔与肛周清洁、房间通风', see: '1~2天内联系主管医生安排升白治疗，3~5天复查血常规' } },
      { when: v => v < 0.5, grade: '重度减少（粒细胞缺乏）', tag: 'danger', plan: { meds: '通常需住院治疗：静脉抗生素+升白针（G-CSF），由医生评估', care: '严格防护：全程戴口罩、食物彻底做熟、每天测体温', see: '立即联系医生或急诊；一旦发热≥38℃直接急诊（发热性中性粒细胞减少属急症）' } }
    ]
  },
  {
    id: 'plt', icon: '🛡️', name: '血小板减少',
    applies: r => r.PLT != null,
    val: r => r.PLT,
    unit: '×10⁹/L',
    levels: [
      { when: v => v >= 100, grade: '正常/轻度偏低', tag: 'ok' },
      { when: v => v >= 75, grade: '轻度减少', tag: 'info', plan: { meds: '一般暂不需升板药物，以观察为主（医生可能选口服升板药）', care: '软毛牙刷、防磕碰跌倒、减少剧烈活动、不抠鼻', see: '按医嘱1~2周复查血常规' } },
      { when: v => v >= 50, grade: '中度减少', tag: 'warn', plan: { meds: '常用促血小板生成药：马来酸阿伐曲泊帕、重组人血小板生成素（TPO）、白介素-11（遵医嘱选用）；化疗一般需暂停', care: '严防出血：观察皮肤瘀斑、牙龈出血、黑便；防便秘（用力排便有风险）', see: '尽快联系医生，按医嘱复查与用药' } },
      { when: v => v < 50, grade: '重度减少', tag: 'danger', plan: { meds: '通常需输注血小板和/或促血小板生成药物，住院或门诊密切随访', care: '绝对防出血：任何部位出血及时记录；头痛呕吐加重立即就医', see: '立即就医' } }
    ]
  },
  {
    id: 'hgb', icon: '❤️', name: '贫血（血红蛋白低）',
    applies: r => r.HGB != null,
    val: r => r.HGB,
    unit: 'g/L',
    levels: [
      { when: v => v >= 115, grade: '正常', tag: 'ok' },
      { when: v => v >= 90, grade: '轻度贫血', tag: 'info', plan: { meds: '以饮食营养为主：红肉、动物肝脏、深色蔬菜+维C促进铁吸收；可遵医嘱用生血类口服药辅助', care: '起身放慢（三个30秒）防头晕跌倒', see: '2周后复查血常规' } },
      { when: v => v >= 70, grade: '中度贫血', tag: 'warn', plan: { meds: '医生可能评估促红细胞生成素（EPO）治疗；铁剂/叶酸/维生素B12按缺乏情况补充', care: '多休息，活动有人陪同；心慌明显时静坐', see: '1~2周内就诊复查' } },
      { when: v => v < 70, grade: '重度贫血', tag: 'danger', plan: { meds: '通常需输注红细胞，口服药仅辅助', care: '以卧床休息为主，防跌倒；面色苍白加重、气促及时呼救', see: '尽快就医评估输血' } }
    ]
  },
  {
    id: 'liver', icon: '🫀', name: '肝功能损伤',
    applies: r => r.ALT != null || r.AST != null,
    val: r => Math.max(r.ALT || 0, r.AST || 0),
    unit: 'U/L（取ALT/AST较高值）',
    extra: r => (r.TBIL != null && r.TBIL > 20.5) ? '总胆红素 ' + r.TBIL + ' µmol/L 偏高：提示肝脏代谢排泄受影响，请一并告知医生。' : null,
    levels: [
      { when: v => v >= 120, grade: '明显肝损伤', tag: 'danger', plan: { meds: '通常需暂停化疗+静脉保肝：甘草酸制剂（如异甘草酸镁）、还原型谷胱甘肽、多烯磷脂酰胆碱（遵医嘱）', care: '停用一切保健品与不明草药，清淡饮食，绝对禁酒', see: '尽快就诊：复查肝功能+胆红素，排查肝炎等其他肝损原因' } },
      { when: v => v >= 80, grade: '中度升高', tag: 'warn', plan: { meds: '口服保肝药常选：多烯磷脂酰胆碱、甘草酸二铵、双环醇（遵医嘱）', care: '注意休息、清淡饮食、停保健品', see: '1~2周复查肝功能；持续升高联系医生，化疗或需调整' } },
      { when: v => v > 50, grade: '轻度升高', tag: 'info', plan: { meds: '可遵医嘱口服保肝药（如多烯磷脂酰胆碱）', care: '清淡饮食、避免熬夜和油腻', see: '2周内复查肝功能' } },
      { when: v => true, grade: '正常', tag: 'ok' }
    ]
  }
];
/* 生成一条检查记录的应对参考HTML（无异常时返回空串） */
function chmoResponseHtml(r) {
  r = r || {};
  const secs = [];
  for (const mod of CHMO_RESPONSE) {
    if (!mod.applies(r)) continue;
    const v = mod.val(r);
    const lv = mod.levels.find(L => L.when(v));
    if (!lv || !lv.plan) continue;
    const ex = mod.extra ? mod.extra(r) : null;
    const border = lv.tag === 'danger' ? 'var(--danger)' : lv.tag === 'warn' ? 'var(--warn)' : 'var(--accent)';
    secs.push('<div style="border:1.5px solid ' + border + ';border-radius:14px;padding:11px 13px;margin-bottom:10px">' +
      '<div class="spread"><b>' + mod.icon + ' ' + esc(mod.name) + '</b><span class="chip ' + (lv.tag === 'danger' ? 'red' : lv.tag === 'warn' ? 'amber' : 'blue') + '">' + esc(lv.grade) + '（' + v + ' ' + mod.unit + '）</span></div>' +
      '<div class="small" style="margin-top:7px;line-height:1.75">' +
      '<div>💊 <b>用药参考：</b>' + esc(lv.plan.meds) + '</div>' +
      '<div>🏠 <b>居家照护：</b>' + esc(lv.plan.care) + '</div>' +
      '<div>🏥 <b>就医提示：</b>' + esc(lv.plan.see) + '</div></div>' +
      (ex ? '<div class="tiny" style="margin-top:6px;color:var(--danger)">⚠️ ' + esc(ex) + '</div>' : '') +
      '</div>');
  }
  if (!secs.length) return '';
  return '<div class="fhead" style="margin-left:0">📋 针对性应对参考（骨髓抑制 · 肝损）</div>' + secs.join('') +
    '<p class="tiny muted" style="margin-top:2px">分级与常用药物依据化疗期骨髓抑制/肝损防治通行共识整理，仅供照护参考，具体用药品种与剂量必须由主治医生决定。</p>';
}
