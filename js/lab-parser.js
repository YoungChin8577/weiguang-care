'use strict';
/* ============ 化验单 OCR 文本智能解析引擎 ============
   修复并强化 V1.x 的已知误判：
   1) 剔除"血小板分布宽度(PDW)/平均血小板体积(MPV)/血小板压积(PCT)/红细胞分布宽度(RDW)/MCV/MCH/MCHC"等干扰行，
      杜绝把 PDW 15.2 误认为血小板 15.2 触发假急症；
   2) 补全常用英文缩写（PLT/NEUT/ANC/RBC/LYM/CRP）并加严格词边界，防"PLT→ALT""CRP→CREA"串台；
   3) 模糊匹配仅针对长度≥3的中文项目名，并按"命中别名自身长度"计算编辑距离阈值；
   4) fixDecimal 仅对超出上限的数值（小数点丢失）做除10修复，不对小于下限的值做无意义缩小。 */

const EXCLUDE_LINE_RE = /血小板分布宽度|平均血小板体积|血小板压积|大血小板|血小板平均体积|红细胞分布宽度|平均红细胞|平均血红蛋白|白细胞分类|淋巴细胞百分比|淋巴细胞比率|单核细胞|嗜酸性|嗜碱性|(?<![a-z])(pdw|mpv|pct|plcr|p-lcr|rdw|mcv|mch|mchc|mono|eo|baso)(?![a-z])/i;

const LAB_ALIASES = [
  ['NEUT_PCT', ['中性粒细胞百分比', '中性粒细胞比率', '中性粒细胞的百分', '中性细胞比率', '中性粒%', 'neut%']],
  ['NEUT',     ['中性粒细胞绝对值', '中性粒细胞数目', '中性粒细胞计数', '中性粒细胞#', '中性粒细胞数', '中性粒#', 'neut#', 'anc', 'neut']],
  ['LYM',      ['淋巴细胞绝对值', '淋巴细胞数目', '淋巴细胞计数', '淋巴细胞#', '淋巴#', 'lym#', 'lym']],
  ['WBC',      ['白细胞计数', '白细胞数目', '白细胞数', '白细胞', 'wbc']],
  ['RBC',      ['红细胞计数', '红细胞数目', '红细胞数', '红细胞', 'rbc']],
  ['HGB',      ['血红蛋白浓度', '血红蛋白测定', '血红蛋白', 'hgb', 'hb']],
  ['HCT',      ['红细胞压积', '血细胞比容', '红细胞比容', 'hct']],
  ['PLT',      ['血小板计数', '血小板数目', '血小板数', '血小板', 'plt']],
  ['ALT',      ['丙氨酸氨基转移酶', '丙氨酸转氨酶', '谷丙转氨酶', '谷丙', 'alt']],
  ['AST',      ['天门冬氨酸氨基转移酶', '天冬氨酸氨基转移酶', '谷草转氨酶', '谷草', 'ast']],
  ['TBIL',     ['总胆红素', 'tbil']],
  ['ALB',      ['白蛋白', 'alb']],
  ['CREA',     ['血肌酐', '肌酐', 'crea', 'scr']],
  ['BUN',      ['尿素氮', '尿素', 'bun']],
  ['GLU',      ['空腹血糖', '葡萄糖测定', '葡萄糖', '血糖', 'glu']],
  ['K',        ['血钾', '钾离子', '钾']],
  ['NA',       ['血钠', '钠离子', '钠']],
  ['CA',       ['血钙', '钙离子', '钙']],
  ['CRP',      ['超敏c反应蛋白', 'c-反应蛋白', 'c反应蛋白', 'hs-crp', 'crp']],
  ['TEMP',     ['体温']],
  ['HR',       ['心率', '脉搏']],
  ['SPO2',     ['血氧饱和度', '血氧', 'spo2']],
  ['WT',       ['体重']]
];

function buildAliasPattern(aliases) {
  const parts = [...aliases].sort((a, b) => b.length - a.length).map(a => {
    const escRe = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    /* 纯英文缩写加左右字母边界，防止 plt/alt/crp/neut 互相包含或命中单位字母 */
    if (/^[a-z0-9#%-]+$/i.test(a)) {
      const noPct = (a === 'neut') ? '(?!%)' : '';
      return '(?<![a-zA-Z])' + escRe + '(?![a-zA-Z])' + noPct;
    }
    return escRe;
  });
  return new RegExp('(?:' + parts.join('|') + ')[^0-9\\-\\.]{0,16}(-?[0-9]+\\.?[0-9]*)', 'i');
}

const LAB_RULES = LAB_ALIASES.map(([key, aliases]) => ({
  key,
  re: buildAliasPattern(aliases)
}));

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

/* 中文别名模糊纠错：仅对≥3字中文行首标签触发，避免英文缩写错配成无关项目 */
function fuzzyMatchKey(label) {
  label = String(label || '').toLowerCase().trim();
  if (label.length < 3 || !/[\u4e00-\u9fa5]/.test(label)) return null;
  if (/分布宽度|平均|压积|比容|比率|百分比/.test(label)) return null;
  let bestKey = null, bestAlias = '', bestD = 1e9;
  for (const { key, a } of ALIAS_FLAT) {
    if (!/[\u4e00-\u9fa5]/.test(a)) continue;
    if (Math.abs(a.length - label.length) > 2) continue;
    const d = levDist(label, a);
    if (d < bestD) { bestD = d; bestKey = key; bestAlias = a; }
  }
  if (!bestKey) return null;
  const th = bestAlias.length <= 3 ? 1 : 2;
  return bestD <= th ? bestKey : null;
}

const RANGE_FIX = {
  TEMP: [33, 43], HGB: [30, 260], PLT: [10, 800], GLU: [1.1, 40], K: [1.2, 8],
  CREA: [15, 1500], WBC: [0.3, 80], NEUT: [0.05, 45], LYM: [0.05, 20],
  RBC: [1, 9], NEUT_PCT: [5, 100], ALB: [15, 70], ALT: [3, 1500], AST: [3, 1500], CRP: [0, 400]
};

/* 仅当数值大于上限（小数点丢失）时才尝试除10修复，不对小于下限的值缩小 */
function fixDecimal(key, v0) {
  const rg = RANGE_FIX[key];
  if (!rg || v0 <= rg[1]) return v0;
  let v = v0;
  for (let i = 0; i < 4; i++) {
    v = v / 10;
    if (v >= rg[0] && v <= rg[1]) return Math.round(v * 100) / 100;
  }
  return v0;
}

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
  if (v0 > rg[1]) {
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
  return v0;
}

function parseLabText(text) {
  const out = { items: {}, bp: null };
  const lines = String(text || '').split(/[\r\n;；]+/);
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, '').replace(/(\d)[,，](\d{3})/g, '$1$2').replace(/(\d)(?:10\^|10\*|×10|x10|X10|\*10|10E|10e)/g, '$1@$2');
    if (!line) continue;
    /* 整行属于干扰派生项（如血小板分布宽度/PDW/平均血小板体积/MCV）直接跳过 */
    if (EXCLUDE_LINE_RE.test(line)) continue;
    let matched = false;
    for (const rule of LAB_RULES) {
      if (out.items[rule.key] != null) continue;
      const m = line.match(rule.re);
      if (m) {
        const n = parseFloat(m[1]);
        if (isFinite(n)) {
          out.items[rule.key] = smartValue(rule.key, m[1]);
          matched = true;
        }
      }
    }
    if (!matched) {
      const label = (line.match(/^[^0-9@\-.(（]+/) || [''])[0];
      if (label.length >= 3) {
        const low = label.toLowerCase();
        let key = null;
        for (const { key: k, a } of ALIAS_FLAT) {
          if (a.length >= 4 && /[\u4e00-\u9fa5]/.test(a) && (low.includes(a) || label.includes(a))) { key = k; break; }
        }
        if (!key) key = fuzzyMatchKey(label);
        if (key && out.items[key] == null) {
          const tail = line.slice(label.length).match(/(-?[0-9][0-9\.]*)/);
          if (tail) out.items[key] = smartValue(key, tail[1]);
        }
      }
    }
    if (!out.bp) {
      const bm = line.match(/(\d{2,3})[\/\\](\d{2,3})/);
      if (bm) {
        const s = +bm[1], d = +bm[2];
        if (s >= 60 && s <= 260 && d >= 40 && d <= 160) out.bp = { sys: s, dia: d };
      }
    }
  }
  return out;
}
