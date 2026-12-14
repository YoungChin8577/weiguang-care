'use strict';
/* ============ 预设词典 / 标签注册表 / 内置科普文章 / V2.0 示例数据 ============ */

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

const DEFAULT_COST_CATS = ['治疗费', '手术费', '放射治疗费', '化疗药费', '药品费', '检查检验费', '床位费', '护工费', '医材耗材费', '餐食费', '营养保健品', '交通食宿', '康复护理', '其他'];
const DEFAULT_SUB_CATS = ['护工费', '护理费', '餐食费', '交通费', '耗材费', '营养品', '陪护用品', '其他'];
const DEFAULT_FILE_KINDS = ['病历', '检查报告', '影像资料', '出院小结', '发票收据', '证件', '其他'];
const DEFAULT_LAB_TYPES = ['血常规', '肝肾功能', '体征', '其他'];
const DEFAULT_MEMO_GROUPS = ['医疗', '费用报销', '生活照护', '证件资料'];

const DEFAULT_MED_TAGS = [
  { id: 'tg-cocktail-supp', name: '鸡尾酒-保健品' },
  { id: 'tg-cocktail-drug', name: '鸡尾酒-药品' },
  { id: 'tg-chemo', name: '化疗药物' },
  { id: 'tg-chronic', name: '基础病药物' },
  { id: 'tg-aux', name: '辅助治疗药物' },
  { id: 'tg-anti-ep', name: '癫痫药物' }
];

const TAG_KINDS = [
  { key: 'medTags', name: '药品标签', icon: '💊', mode: 'id', users: () => S.meds, field: 'tagId',
    purpose: '给药品分类（如化疗药物 / 癫痫药物 / 鸡尾酒-保健品），药品列表可按标签筛选。', placeholder: '如：靶向药' },
  { key: 'costCats', name: '花费分类', icon: '💰', mode: 'name', users: () => S.costs, field: 'cat',
    purpose: '花费台账的分类，同时用于按分类统计与报销导出。', placeholder: '如：康复理疗费' },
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
  if (!Array.isArray(S.medTags)) S.medTags = DEFAULT_MED_TAGS.map(t => ({ ...t }));
  const defs = { costCats: DEFAULT_COST_CATS, subCats: DEFAULT_SUB_CATS, fileKinds: DEFAULT_FILE_KINDS, labTypes: DEFAULT_LAB_TYPES, memoGroups: DEFAULT_MEMO_GROUPS };
  for (const key in defs) {
    if (!Array.isArray(S[key])) S[key] = defs[key].map((n, i) => ({ id: key + '-' + i, name: n }));
  }
}
function tagOptions(key, cur) {
  const list = tagNames(key).slice();
  if (cur && !list.includes(cur)) list.unshift(cur);
  return list;
}
function tlCatToCostCat(cat) {
  if (tagNames('costCats').includes(cat)) return cat;
  return ({ '住院用药': '药品费', '出院带药': '药品费', '化验费': '检查检验费', '检查费': '检查检验费', '材料耗材费': '医材耗材费', '护理费': '康复护理', '输血费': '治疗费' })[cat] || '治疗费';
}
const TL_COST_CATS = ['床位费', '住院用药', '出院带药', '药品费', '手术费', '治疗费', '放射治疗费', '化疗药费', '化验费', '检查费', '医材耗材费', '餐食费', '护理费', '护工费', '输血费', '营养保健品', '交通食宿', '康复护理', '其他'];
const TL_DOC_KINDS = ['发票', '病历/出院小结', '诊断证明', '费用清单', '检查报告', '其他'];

const MED_PRESETS = [
  { name: '替莫唑胺胶囊（化疗药）', strength: '100mg/粒', unit: '粒', perDose: 2, note: '可选5+23周期/7+7/每日小剂量；睡前空腹整粒吞服，避西柚/杨桃/石榴', cycle: true, times: '21:00', tag: 'tg-chemo' },
  { name: '左乙拉西坦片（抗癫痫·一线）', strength: '0.5g/片', unit: '片', perDose: 1, note: '非肝酶诱导首选一线药，每日固定时间，不可漏服骤停', times: '08:00,20:00', tag: 'tg-anti-ep' },
  { name: '拉考沙胺片（抗癫痫·一线）', strength: '50mg/片', unit: '片', perDose: 1, note: '非肝酶诱导一线药，每日定时服用，不可骤停', times: '08:00,20:00', tag: 'tg-anti-ep' },
  { name: '丙戊酸钠缓释片（抗癫痫）', strength: '0.5g/片', unit: '片', perDose: 1, note: '不可骤停；定期复查血药浓度、血小板与肝功能', times: '08:00,20:00', tag: 'tg-anti-ep' },
  { name: '地塞米松片（降脑水肿激素）', strength: '0.75mg/片', unit: '片', perDose: 1, note: '常用于缓解脑水肿；支持0.5片减量，晨服，切勿骤停，配合护胃及监测血糖血压', times: '08:00', tag: 'tg-aux' },
  { name: '西咪替丁片（护胃）', strength: '0.2g/片', unit: '片', perDose: 1, note: 'H2受体拮抗剂护胃；使用激素期间按医嘱配合', times: '08:00,20:00', tag: 'tg-aux' },
  { name: '昂丹司琼（止吐）', strength: '8mg/片', unit: '片', perDose: 1, note: '化疗前30分钟按医嘱预防性服用，注意可引起便秘', times: '20:30', tag: 'tg-aux' },
  { name: '利可君片（升白）', strength: '20mg/片', unit: '片', perDose: 1, note: '白细胞/中性粒低下时遵医嘱使用', times: '08:00,20:00', tag: 'tg-aux' },
  { name: '马来酸阿伐曲泊帕片（升血小板）', strength: '20mg/片', unit: '片', perDose: 1, note: '血小板低下时遵医嘱服用，通常随食物同服', times: '08:00', tag: 'tg-aux' },
  { name: '乳果糖口服液（通便）', strength: '15mL/袋', unit: 'mL', perDose: 15, note: '防治便秘防用力升颅压；早餐时服用', times: '08:00', tag: 'tg-aux' },
  { name: '甘露醇注射液（脱水降颅压）', strength: '250mL/瓶', unit: 'mL', perDose: 125, note: '按医嘱使用，监测肾功电解质', times: '', tag: 'tg-aux' },
  { name: '营养补剂（如维生素D3/蛋白粉）', strength: '', unit: '粒', perDose: 1, note: '营养支持；围手术期及低血小板期需与医生核对抗凝类补剂', times: '08:00', tag: 'tg-cocktail-supp' }
];

/* 20类专病症状 + 其他 */
const SYMPTOM_PRESETS = [
  { id: 'epilepsy', name: '癫痫发作', icon: '⚡', fields: [{ key: 'duration', label: '持续时间（分钟）', type: 'number', hint: '>5分钟或连续未清醒 → 立即拨打120' }, { key: 'form', label: '发作形式', type: 'select', options: ['全身大发作', '局部抽搐', '愣神/失神', '其他'] }, { key: 'trigger', label: '可能诱因', type: 'text', placeholder: '漏服/熬夜/发热' }, { key: 'handle', label: '处理方式', type: 'select', options: ['自行缓解（单次短发作无需紧急用药）', '服用日常抗癫痫药', '使用备用急救药（地西泮鼻喷/咪达唑仑口腔膜，遵医嘱）', '呼叫120', '送医', '其他'] }, { key: 'after', label: '发作后状态', type: 'text', placeholder: '如：昏睡1小时，醒后意识清楚' }] },
  { id: 'headache', name: '头痛', icon: '🤕', fields: [{ key: 'pos', label: '部位', type: 'text' }, { key: 'vas', label: '疼痛评分（0无痛~10最难忍）', type: 'number' }, { key: 'accomp', label: '伴随症状', type: 'text', placeholder: '喷射呕吐/视物模糊/发热' }, { key: 'med', label: '应对/用药', type: 'text', hint: '化疗/低血小板期避免布洛芬等，遵医嘱处理' }] },
  { id: 'vomit', name: '恶心/呕吐', icon: '🤮', fields: [{ key: 'times', label: '次数', type: 'number' }, { key: 'jet', label: '是否喷射状', type: 'switch' }, { key: 'med', label: '处理与用药', type: 'text' }] },
  { id: 'fever', name: '发热', icon: '🌡️', fields: [{ key: 'temp', label: '最高体温（℃）', type: 'number', hint: '≥38℃ 将自动核查近14天中性粒细胞水平' }, { key: 'handle', label: '处理', type: 'text' }] },
  { id: 'hemiplegia', name: '偏瘫/肢体无力', icon: '💪', fields: [{ key: 'side', label: '部位', type: 'select', options: ['左侧上肢', '左侧下肢', '左侧上下肢', '右侧上肢', '右侧下肢', '右侧上下肢', '面部', '其他'] }, { key: 'strength', label: '肌力分级', type: 'select', options: ['0级 完全瘫痪', '1级 可见肌肉收缩', '2级 可平移', '3级 可抬起', '4级 可对抗阻力', '5级 正常'] }, { key: 'change', label: '与之前对比', type: 'select', options: ['加重', '相仿', '好转'] }] },
  { id: 'delirium', name: '谵妄/意识模糊', icon: '🌫️', fields: [{ key: 'duration', label: '持续/时段', type: 'text', placeholder: '如：夜间明显' }, { key: 'sign', label: '具体表现', type: 'textarea' }, { key: 'trigger', label: '可能诱因', type: 'text', placeholder: '感染/便秘/低钠/激素' }, { key: 'handle', label: '处理', type: 'text' }] },
  { id: 'dvt', name: '下肢肿胀/疑似血栓', icon: '🦵', fields: [{ key: 'side', label: '部位', type: 'select', options: ['左下肢', '右下肢', '双下肢'] }, { key: 'sign', label: '表现（肿胀/疼痛/发红/皮温高）', type: 'text' }, { key: 'chest', label: '是否伴胸闷气短', type: 'switch' }] },
  { id: 'dysphagia', name: '吞咽困难/饮水呛咳', icon: '🥤', fields: [{ key: 'degree', label: '表现', type: 'select', options: ['偶发喝水呛咳', '频繁喝水呛咳', '半流食困难', '完全无法进食'] }, { key: 'diet', label: '当前食物性状', type: 'text', placeholder: '增稠糊状/半流质/鼻饲' }] },
  { id: 'neuro', name: '视力/言语/步态异常', icon: '👁️', fields: [{ key: 'kind', label: '类型', type: 'select', options: ['视物模糊', '复视', '言语不清', '找词困难', '走路不稳', '其他'] }, { key: 'sign', label: '具体表现', type: 'text' }] },
  { id: 'skin', name: '头皮/皮疹/电场皮炎', icon: '🩹', fields: [{ key: 'pos', label: '部位', type: 'select', options: ['放疗照射区头皮', '电场贴片处', '躯干四肢', '其他'] }, { key: 'sign', label: '皮肤状态', type: 'select', options: ['发红瘙痒', '脱皮干燥', '水泡/破溃渗液', '皮疹'] }] },
  { id: 'ulcer', name: '口腔溃疡/咽痛', icon: '👄', fields: [{ key: 'eat', label: '是否影响喝水进食', type: 'switch' }, { key: 'white', label: '是否见白色膜状物', type: 'switch' }] },
  { id: 'fatigue', name: '癌因性疲乏/极度乏力', icon: '🔋', fields: [{ key: 'impact', label: '影响程度', type: 'select', options: ['轻度（不影响日常）', '中度（需多休息）', '重度（多卧床）'] }] },
  { id: 'phantosmia', name: '幻嗅/幻觉', icon: '👃', fields: [{ key: 'smell', label: '气味/内容', type: 'text', placeholder: '如：焦糊味/金属味' }, { key: 'stare', label: '是否伴愣神或抽动', type: 'switch' }] },
  { id: 'wound', name: '术后伤口红肿渗液', icon: '🔴', fields: [{ key: 'fluid', label: '渗液性状', type: 'select', options: ['无渗液仅红肿', '淡黄血性液', '清亮如水（警惕脑脊液漏）', '脓性分泌物'] }] },
  { id: 'constipation', name: '便秘', icon: '🚽', fields: [{ key: 'days', label: '未排便天数', type: 'number' }, { key: 'med', label: '用药（乳果糖等）', type: 'text' }] },
  { id: 'diarrhea', name: '腹泻', icon: '💧', fields: [{ key: 'times', label: '每日次数', type: 'number' }, { key: 'shape', label: '性状', type: 'text' }] },
  { id: 'appetite', name: '食欲差/消瘦', icon: '🍚', fields: [{ key: 'intake', label: '进食情况', type: 'text', placeholder: '如：只吃半碗粥/安素两杯' }] },
  { id: 'insomnia', name: '失眠', icon: '🌙', fields: [{ key: 'sleepat', label: '入睡时间', type: 'time' }, { key: 'wake', label: '夜醒次数', type: 'number' }] },
  { id: 'fall', name: '跌倒/外伤', icon: '🚨', fields: [{ key: 'pos', label: '受伤部位', type: 'text' }, { key: 'head', label: '是否撞击头部', type: 'switch' }, { key: 'handle', label: '处理', type: 'textarea' }] },
  { id: 'mood', name: '情绪低落/烦躁', icon: '😔', fields: [{ key: 'sign', label: '表现', type: 'textarea' }] },
  { id: 'other', name: '其他症状', icon: '✍️', fields: [] }
];

const DEFAULT_SCHEDULE = [
  { id: 'sc1', icon: '☀️', time: '07:00', title: '起床洗漱，三个30秒慢起身', on: true },
  { id: 'sc2', icon: '🍚', time: '07:30', title: '吃早餐（高蛋白：蛋奶/鱼禽）', on: true },
  { id: 'sc3', icon: '💊', time: '08:00', title: '早晨的药（勿漏服抗癫痫药）', on: true },
  { id: 'sc4', icon: '🚶', time: '10:00', title: '有人陪同散步/踝泵与康复练习', on: true },
  { id: 'sc5', icon: '🍚', time: '12:00', title: '吃午餐', on: true },
  { id: 'sc6', icon: '😴', time: '13:00', title: '短时午休（20-30分钟）', on: true },
  { id: 'sc7', icon: '🍎', time: '15:00', title: '加餐、饮水、认知/语言小练习', on: true },
  { id: 'sc8', icon: '🍚', time: '18:00', title: '吃晚餐', on: true },
  { id: 'sc9', icon: '💊', time: '20:00', title: '晚上的药', on: true },
  { id: 'sc10', icon: '🌙', time: '21:30', title: '洗漱，安抚放松准备睡觉', on: true },
  { id: 'sc11', icon: '🛏️', time: '22:00', title: '上床睡觉（留夜灯防跌倒）', on: true }
];
const DEFAULT_SOOTHING = [
  '我很安全，家人就在身边。', '今天已经做得很好了。', '慢慢呼吸，一切都会稳稳度过。',
  '医生和家人都一直在陪着我。', '我记得家人的名字，他们都很爱我。', '不着急，一件一件慢慢做。',
  '现在的难受会慢慢过去的。', '按时休息、按时吃药，身体在恢复中。'
];
function ensureDefaults() {
  if (!S.schedule || !S.schedule.length) S.schedule = JSON.parse(JSON.stringify(DEFAULT_SCHEDULE));
  ensureTagDicts();
  if (!S.soothing || !S.soothing.length) S.soothing = DEFAULT_SOOTHING.slice();
  if (!S.memory) S.memory = { identity: {}, items: [] };
  if (!S.knowledge) S.knowledge = { custom: [] };
  if (!S.checkins) S.checkins = {};
  if (!S.settings) S.settings = { bigFont: false, lastBackupAt: 0 };
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('big', !!S.settings.bigFont);
  }
}

/* ---------- 内置专病科普（已统一口径：ANC≥1.5 & PLT≥100，标注证据级别） ---------- */
const KB_ARTICLES = [
  { id: 'kb1', emoji: '🗺️', tag: '指南标准', title: '胶质瘤标准治疗全流程（WHO CNS5 分型要点）', body: '<p>胶质瘤依据分子分型决定治疗路径：</p><ul><li><b>1. 手术</b>：最大安全切除并获取分子病理（IDH、MGMT、1p/19q、TERT、H3K27M），术后 <b>48-72 小时</b>内做基线增强 MRI。</li><li><b>2. 放疗准备</b>：GBM 尽量术后 4 周内（星形 4-6 周内）启动调强放疗（通常 60Gy/30 次；高龄或 KPS<60 可用大分割短程）。</li><li><b>3. 同步与辅助化疗</b>：GBM 标准为放疗同步替莫唑胺后行 5+23 辅助周期（± 电场 TTFields）；1p/19q 共缺失少突经典走放疗 + PCV 序贯。</li><li><b>4. 随访</b>：高级别每 2-3 月、低级别每 6 月增强 MRI，结合灌注/MRS/PET 鉴别假性进展与放射性坏死。</li></ul>' },
  { id: 'kb2', emoji: '🩸', tag: '指南标准', title: '血象监测要点与替莫唑胺参考标准', body: '<p>替莫唑胺 5+23 周期的骨髓抑制谷底通常在给药后 <b>第 14~21 天</b>，建议中期（约第 7-21 天按医嘱）及下周期前复查血常规。</p><table><tr><th>血象（唯一参考口径）</th><th>通行参考方向（遵医嘱）</th></tr><tr><td>中性粒 ≥1.5 且 血小板 ≥100</td><td>达到常规全量继续标准参考</td></tr><tr><td>中性粒 1.0~1.49 或 血小板 50~99</td><td>未达全量标准，常由医生评估暂缓或减量</td></tr><tr><td>中性粒 <1.0 或 血小板 <50</td><td>通常暂停本周期化疗，行升白/升板治疗并3-7天复查</td></tr></table><p>⚠️ <b>发热≥38℃且中性粒<1.0</b> 属化疗急症，请立即急诊！</p>' },
  { id: 'kb3', emoji: '💊', tag: '指南标准', title: '替莫唑胺服药与饮食避坑要点', body: '<ul><li><b>空腹整粒吞服</b>：睡前餐前 1 小时或餐后 2 小时整粒吞服，不打开嚼碎。</li><li><b>忌同服水果</b>：避开<b>西柚（葡萄柚）、杨桃、石榴</b>（强抑制 CYP3A4）。</li><li><b>止吐搭配</b>：按医嘱在服药前 30 分钟用止吐药；5-HT3 止吐药易致便秘需提早预防。</li><li><b>漏服/呕吐</b>：切勿私自补服双倍，直接联系主管医生。</li></ul>' },
  { id: 'kb4', emoji: '⚡', tag: '指南标准', title: '抗癫痫药使用与减停（dGRE 2025/2026 指南）', body: '<ul><li><b>首选一线</b>：<b>左乙拉西坦、拉考沙胺</b>（非肝酶诱导型，不干扰化疗药代谢）；二线备选丙戊酸、布瓦西坦。</li><li><b>避开肝酶诱导药</b>：如卡马西平、奥卡西平，可能降低替莫唑胺等药效（换药由医生决定）。</li><li><b>绝不可骤停</b>：突然停药极易诱发癫痫持续状态！</li><li><b>减停时机</b>：术前无发作仅术后预防者多在 14 天内减停；术后有发作者常需无发作 3-12 月后行视频脑电图综合评估；<b>GBM 相关癫痫指南不推荐停药</b>。</li></ul>' },
  { id: 'kb5', emoji: '💉', tag: '指南标准', title: '激素（地塞米松）使用与减量注意', body: '<ul><li>用于控制瘤周水肿；切忌自行骤停或大幅减量，避免颅压反跳。</li><li>长期服用注意监测血糖、血压与低钾，多在晨间服用减轻夜间失眠。</li><li>需配护胃药；近期研究警示部分 PPI（如奥美拉唑类）可能不利 GBM 预后，护胃选型请咨询主治医生。</li></ul>' },
  { id: 'kb6', emoji: '🩻', tag: '指南标准', title: '强化灶变大 = 复发？看懂假性进展与放射性坏死', body: '<ul><li><b>假性进展</b>：放化疗后 <b>6-12 周</b>常见，实为治疗有效炎症水肿，可自发缩小；<b>MGMT 甲基化者发生率可高达 90%</b>。</li><li><b>放射性坏死（RN）</b>：放疗后 <b>6-24 个月</b>警惕（发生率 4%-30%），增强呈“奶酪/皂泡样”，需依 EANO 2026 共识结合<b>MR 灌注（rCBV）+ MRS + 氨基酸 PET</b>综合鉴别，治疗常需激素或贝伐珠单抗。</li></ul><p>在「🧭 指南 → 护理与禁忌」可查完整 6 类术后病变影像对照表。</p>' },
  { id: 'kb7', emoji: '☢️', tag: '指南标准', title: '放疗与电场治疗（TTFields）日常护理', body: '<ul><li><b>放疗</b>：保留定位标记线勿擦洗，温水轻柔洗头，忌抹普通防辐射喷雾；注意放疗期疲乏与脑水肿信号。</li><li><b>电场治疗</b>：新诊断 GBM 标准联合手段之一；需剃发贴片、每日佩戴 <b>≥18 小时</b> 才有充分获益，每次换贴片注意清洁透气防治头皮皮炎。</li></ul>' },
  { id: 'kb8', emoji: '🥣', tag: '指南标准', title: '全周期营养饮食：地中海饮食与特医食品', body: '<ul><li><b>首选地中海饮食</b>：全谷物≥一半、足量深海鱼虾蛋奶高蛋白（1.2-2.0g/kg/天）、橄榄油低温快炒、多蔬菜低糖水果、少红肉与加工肉。</li><li><b>误区</b>：切勿相信“饿死肿瘤”，营养不良会直接拖垮放化疗耐受。</li><li><b>生酮饮食</b>：属严格医学营养干预，术后急性期/肝肾异常/糖尿病严禁自行启用。</li></ul>' },
  { id: 'kb9', emoji: '🆘', tag: '指南标准', title: '居家癫痫发作与急症红线速记', body: '<p>口诀：<b>沙发-侧卧-计时-记录</b>。单次 2 分钟内自停只需保护并记录；持续/丛集使用备用急救药（如地西泮鼻喷/咪达唑仑口腔膜）；<b>超过 5 分钟或反复未醒立即拨打 120</b>，勿往嘴里塞物、勿掐人中。</p>' },
  { id: 'kb10', emoji: '🛋️', tag: '指南标准', title: '术后 6 个月黄金康复与“隐性脑损伤”', body: '<ul><li><b>隐性脑损伤</b>：注意力下降、记忆退化、反应慢或情绪暴躁是神经受损的直接结果，不是患者“不配合”。</li><li><b>康复重点</b>：防血栓（踝泵+腿围）、吞咽分级防呛咳、防跌倒改造（三个30秒）、每日 15-30 分钟命名/认知/八段锦/正念练习。</li></ul>' },
  { id: 'kb11', emoji: '📖', tag: '词典', title: '看懂病理与核磁报告常见术语', body: '<table><tr><th>术语</th><th>通俗含义</th></tr><tr><td>IDH 突变/野生</td><td>IDH 突变预后相对较好；IDH 野生 4 级为经典胶母</td></tr><tr><td>MGMT 甲基化</td><td>阳性代表替莫唑胺化疗更敏感、假性进展也更常见</td></tr><tr><td>1p/19q 共缺失</td><td>少突胶质细胞瘤标志，对化疗敏感、预后较优</td></tr><tr><td>TERT / CDKN2A</td><td>辅助评估分子侵袭性与分级的关键指标</td></tr><tr><td>KPS 评分</td><td>体能状态 0-100 分，决定能否耐受强治疗</td></tr><tr><td>FLAIR / DWI / PWI</td><td>FLAIR 看水肿；DWI 看梗死；PWI 看血管灌注鉴别复发</td></tr></table>' },
  { id: 'kb12', emoji: '💬', tag: '就医沟通', title: '5 分钟专家门诊高效沟通与“问诊小抄”', body: '<ul><li>在护理台「病程 → 一键生成问诊小抄」即可自动汇集近期血象、在用药、症状和影像结论。</li><li>复诊必带：增强 MRI 光盘/胶片、血常规/生化、在用药物与症状记录。</li><li>异地就医务必先办<b>异地备案</b>，病理确诊后尽早申请<b>门诊慢特病（门特）</b>。</li></ul>' },
  { id: 'kb13', emoji: '🕊️', tag: '指南标准', title: '早期缓和医疗与生活质量管理（2026 共识）', body: '<p>缓和医疗绝不是“临终才做的放弃”，而是确诊后 4-8 周即可并行的全病程症状管理（痛症、脑水肿、疲乏、抑郁、家属喘息）与温和沟通未来照护意愿（ACP）。</p>' },
  { id: 'kb14', emoji: '🧪', tag: '探索参考', title: '关于靶向/免疫/“鸡尾酒”补剂的科学边界', body: '<p>针对 BRAF V600E、NTRK 融合、MET 融合（如伯瑞替尼）、IDH 突变（如 Vorasidenib）已有对应靶向进展，可结合基因检测在医生指导下评估临床试验。</p><p>病友讨论的营养补剂/老药新用（如褪黑素、VD3、姜黄素、二甲双胍等）<b>均属探索参考，不能替代手术放化疗</b>，且围术期/低血小板期需严查出血与肝肾交互风险。</p>' }
];

/* ---------- V2.0 示例数据（每次生成独立 uid，不重复冲突） ---------- */
function sampleData() {
  const t = todayStr();
  const d = n => addDays(t, -n);
  const st = defaultState();
  st.initialized = true;
  st.patient = {
    name: '陈建国', gender: '男', birth: '1964-02-18', phone: '',
    diagnosis: '右侧颞叶胶质母细胞瘤（GBM，WHO 4级）',
    molecular: 'IDH野生型，MGMT启动子甲基化阳性，TERT启动子突变',
    surgeryDate: d(120), allergy: '青霉素', chronic: '高血压（氨氯地平控制中）', note: '',
    profile: {
      whoGrade: '4', subtype: 'gbm', idh: 'wildtype', mgmt: 'methylated',
      codeletion1p19q: 'no', tert: 'mutant', h3k27m: 'wildtype',
      otherMut: 'Ki-67 约 35%', location: '颞叶', side: '右',
      functionalArea: [], resection: '次全切(STR)', kps: '80',
      firstFoundDate: d(126), secondSurgeryDate: ''
    }
  };
  const p0 = uid(), p1 = uid(), p2 = uid(), p3 = uid(), p4 = uid(), p5 = uid();
  st.phases = [
    { id: p0, name: '术前检查期', start: d(125), end: d(121), color: '#0891b2', notes: '' },
    { id: p1, name: '手术及住院期', start: d(120), end: d(105), color: '#dc2626', notes: '肿瘤次全切除，术后ICU 2天' },
    { id: p2, name: '放疗同步化疗期（STUPP）', start: d(90), end: d(45), color: '#7c3aed', notes: '放疗30次+替莫唑胺每日75mg/m²' },
    { id: p3, name: '辅助化疗·第1周期', start: d(44), end: d(17), color: '#2563eb', cycleDays: '28', notes: '替莫唑胺300mg d1-5' },
    { id: p4, name: '辅助化疗·第2周期', start: d(16), end: '', color: '#0ea5e9', cycleDays: '28', notes: '周期中期血常规：ANC 1.4，医生嘱密切复查' },
    { id: p5, name: '定期随访期', start: addDays(t, 12), end: '', color: '#16a34a', notes: '' }
  ];
  st.treatments = {
    rt: { enabled: true, tech: 'VMAT 旋转调强', totalDose: '60 Gy', totalFractions: 30, doneFractions: 30, startDate: d(90), endDate: d(48), syncTmz: true, hospital: '省人民医院', note: '放疗已结束，进入放疗后6-12周假性进展重点观察期' },
    ttf: { enabled: false, vendor: '', startDate: '', targetHours: 18, logs: [] },
    steroids: {
      enabled: true, drug: '地塞米松',
      steps: [
        { id: uid(), startDate: d(30), endDate: d(15), doseText: '每日1次×1片（0.75mg）晨服', done: true },
        { id: uid(), startDate: d(14), endDate: addDays(t, 3), doseText: '每日1次×0.5片（0.375mg）晨服', done: false }
      ]
    }
  };
  st.labs = [
    { id: uid(), date: d(2), time: '09:30', type: '血常规', items: { WBC: 3.2, NEUT: 1.4, LYM: 1.3, RBC: 4.0, HGB: 112, PLT: 118 }, note: '', phaseId: p4, source: 'ocr', images: [] },
    { id: uid(), date: d(9), time: '10:00', type: '血常规', items: { WBC: 4.1, NEUT: 2.0, LYM: 1.5, HGB: 118, PLT: 156 }, note: '', phaseId: p4, source: 'manual', images: [] },
    { id: uid(), date: d(16), time: '14:20', type: '肝肾功能', items: { ALT: 66, AST: 58, TBIL: 15.2, ALB: 38.5, CREA: 78, GLU: 5.6, K: 3.8 }, note: '化疗第1周期结束复查', phaseId: p3, source: 'manual', images: [] },
    { id: uid(), date: d(30), time: '09:00', type: '血常规', items: { WBC: 6.2, NEUT: 3.4, HGB: 126, PLT: 230, TEMP: 37.6, BP_SYS: 138, BP_DIA: 86 }, note: '低热，多喝水后消退', phaseId: p2, source: 'ocr', images: [] },
    { id: uid(), date: d(44), time: '10:30', type: '血常规', items: { WBC: 7.0, NEUT: 4.2, HGB: 130, PLT: 260, ALT: 38 }, note: '放疗结束，血象正常', phaseId: p2, source: 'manual', images: [] },
    { id: uid(), date: d(1), time: '08:10', type: '体征', items: { TEMP: 36.8, BP_SYS: 132, BP_DIA: 84, HR: 76, WT: 62.5 }, note: '', phaseId: '', source: 'manual', images: [] }
  ];
  const mTmz = uid(), mLev = uid(), mDex = uid();
  st.meds = [
    { id: mTmz, name: '替莫唑胺胶囊', strength: '100mg/粒', dose: '每次3粒', freq: 1, perDose: 3, doseUnit: '粒', times: ['21:00'], cycle: { mode: '5-23', on: 5, off: 23, start: d(16) }, purpose: '辅助化疗（5+23）', active: true, note: '睡前空腹整粒吞服，避西柚/杨桃/石榴', tagId: 'tg-chemo', stock: { qty: 18, mode: 'auto', days: 5, since: d(1) }, createdAt: d(44) },
    { id: mLev, name: '左乙拉西坦片', strength: '0.5g/片', dose: '每次1片', freq: 2, perDose: 1, doseUnit: '片', times: ['08:00', '20:00'], cycle: null, purpose: '预防癫痫（一线非肝酶诱导）', active: true, note: '每日定时服用，不可漏服、不可骤停', tagId: 'tg-anti-ep', stock: { qty: 24, mode: 'auto', days: 5, since: d(1) }, createdAt: d(105) },
    { id: mDex, name: '地塞米松片', strength: '0.75mg/片', dose: '每次0.5片', freq: 1, perDose: 0.5, doseUnit: '片', times: ['08:00'], cycle: null, purpose: '减轻脑水肿', active: true, note: '晨服，遵医嘱递减，勿骤停', tagId: 'tg-aux', createdAt: d(105) }
  ];
  st.medLogs = [
    { id: uid(), medId: mLev, date: d(1), time: '08:00', status: 'taken' },
    { id: uid(), medId: mLev, date: d(1), time: '20:00', status: 'taken' },
    { id: uid(), medId: mDex, date: d(1), time: '08:00', status: 'taken' },
    { id: uid(), medId: mTmz, date: d(16), time: '21:00', status: 'taken' }
  ];
  st.symptoms = [
    { id: uid(), type: 'headache', date: d(5), time: '15:00', sev: 3, data: { pos: '右侧颞部', vas: '4', accomp: '下午明显', med: '卧床抬高30°休息' }, desc: '胀痛，休息后减轻', action: '抬高床头休息1小时', phaseId: p4, recovery: [{ date: d(4), note: '次日起未再痛' }], resolved: true, images: [] },
    { id: uid(), type: 'epilepsy', date: d(20), time: '05:40', sev: 5, data: { duration: '2', form: '全身大发作', trigger: '凌晨睡眠中', handle: '呼叫120', after: '昏睡2小时，醒后意识清楚但乏力' }, desc: '家属发现四肢抽搐、呼之不应，立即侧卧并计时', action: '120送急诊，查头颅CT未见出血，电解质正常，按医嘱调整抗癫痫药', phaseId: p3, recovery: [{ date: d(17), note: '未再发作，复查脑电轻度异常，医生维持现方案' }], resolved: true, images: [] },
    { id: uid(), type: 'appetite', date: d(7), time: '12:30', sev: 2, data: { intake: '每餐半碗粥+安素1杯' }, desc: '化疗后胃口差', action: '少食多餐+全营养粉', phaseId: p4, recovery: [{ date: d(3), note: '食欲基本恢复' }], resolved: true, images: [] },
    { id: uid(), type: 'insomnia', date: d(1), time: '23:00', sev: 2, data: { sleepat: '01:30', wake: '2' }, desc: '激素影响睡眠', action: '调整至晨服问诊中', phaseId: '', recovery: [], resolved: false, images: [] }
  ];
  const tlSx = uid();
  st.timeline = [
    { id: tlSx, type: '手术', title: '右颞叶肿瘤切除术', date: d(120), endDate: d(105), hospital: '省人民医院', dept: '神经外科', doctor: '王主任', content: '全麻下行右颞叶肿瘤次全切除，术后72h内复查增强MRI基线，病理：胶质母细胞瘤（WHO 4级）。', phaseId: p1, images: [], ocrText: '', costTotal: 118000, costSelf: 13200, costLinked: '', costItems: [{ id: uid(), cat: '住院用药', name: '替莫唑胺（自费部分）', amount: 6800, note: '自费用药', cid: '' }], docs: [] },
    { id: uid(), type: '影像(MRI/CT)', title: '术后 72h 基线增强头颅MRI', date: d(117), endDate: '', hospital: '省人民医院', dept: '影像科', doctor: '', content: '术区切除满意，无急性出血梗死，留作后续所有复查对比基线。', phaseId: p1, images: [], ocrText: '', mri: { seqs: ['T1增强', 'FLAIR', 'DWI/ADC'], isBaseline72h: true, conclusion: 'postop', mediaPlace: '客厅书柜黑色光盘盒 + 百度网盘备份' } },
    { id: uid(), type: '放疗', title: '放疗同步替莫唑胺（STUPP）', date: d(90), endDate: d(48), hospital: '省人民医院', dept: '放疗科', doctor: '李医生', content: '旋转调强 VMAT 60Gy/30次 + 同步替莫唑胺。', phaseId: p2, images: [], ocrText: '' },
    { id: uid(), type: '影像(MRI/CT)', title: '放疗后增强头颅MRI复查', date: d(10), endDate: '', hospital: '省人民医院', dept: '影像科', doctor: '', content: '术区边缘少量强化，rCBV灌注未见明显升高，考虑放化疗后改变/疑似假性进展，继续随访。', phaseId: p4, images: [], ocrText: '', mri: { seqs: ['T1增强', 'FLAIR', '灌注(DSC)', 'MRS'], isBaseline72h: false, conclusion: 'pseudo', mediaPlace: '客厅书柜光盘盒' } },
    { id: uid(), type: '门诊', title: '门诊随访（辅助第2周期中期）', date: d(2), endDate: '', hospital: '省人民医院', dept: '神经外科', doctor: '王主任', content: '血象 ANC 1.4，嘱密切复查，暂不自行调量，下周期前重抽血评估。', phaseId: p4, images: [], ocrText: '' }
  ];
  st.costs = [
    { id: uid(), date: d(120), cat: '手术费', amount: 85000, phaseId: p1, note: '手术及住院综合费用', images: [], tlId: tlSx, sub: [] },
    { id: uid(), date: d(119), cat: '护工费', amount: 9000, phaseId: p1, note: '住院期间护工累计', images: [], tlId: tlSx, sub: [
      { id: uid(), date: d(120), cat: '护工费', label: '第1周护工', amount: 2100, note: '' },
      { id: uid(), date: d(113), cat: '护工费', label: '第2周护工', amount: 2100, note: '' },
      { id: uid(), date: d(106), cat: '护工费', label: '第3-4周护工', amount: 4800, note: '含出院协助' }
    ] },
    { id: uid(), date: d(90), cat: '放射治疗费', amount: 58000, phaseId: p2, note: '30次调强放疗', images: [] },
    { id: uid(), date: d(44), cat: '化疗药费', amount: 6800, phaseId: p3, note: '第1周期替莫唑胺', images: [] },
    { id: uid(), date: d(16), cat: '化疗药费', amount: 6800, phaseId: p4, note: '第2周期', images: [] },
    { id: uid(), date: d(10), cat: '检查检验费', amount: 1600, phaseId: p4, note: '增强MRI+灌注', images: [] }
  ];
  st.memos = [
    { id: uid(), date: d(2), title: '下次门诊要问医生的问题', content: '1. 下周期前中性粒恢复到多少可继续辅助化疗？\n2. 最近强化灶变化考虑假性进展，下一次复查要不要再加灌注？\n3. 失眠是不是地塞米松引起的，能否再尝试减量？\n4. 黄金6个月康复重点练哪几项？', pinned: true, images: [], group: '医疗', repeat: 'none', cycleNum: '', cycleUnit: 'day', ref: null },
    { id: uid(), date: d(8), title: '门诊慢特病与异地备案已办好', content: '门特材料已审批，复诊持社保卡直接结算。', pinned: false, images: [], group: '费用报销', repeat: 'none', cycleNum: '', cycleUnit: 'day', ref: null }
  ];
  st.dates = [
    { id: uid(), title: '复查血常规（本周期中期）', date: addDays(t, 5), repeat: 'none', cycleDays: '', note: '重点关注中性粒细胞与血小板' },
    { id: uid(), title: '增强MRI复查（对比72h基线）', date: addDays(t, 45), repeat: 'none', cycleDays: '', note: '带既往全部光盘与小抄' },
    { id: uid(), title: '下周期化疗预计评估日', date: addDays(t, 12), repeat: 'none', cycleDays: '', note: '先抽血再请医生确认' }
  ];
  st.files = [];
  st.memory = {
    identity: { name: '陈建国', birth: '1964-02-18', blood: 'O型', address: 'XX市XX区幸福路', diagnosis: '脑胶质瘤术后化疗中', allergy: '青霉素过敏', contactName: '女儿 陈小雨', contactPhone: '138****8888', contactName2: '儿子 陈大伟', contactPhone2: '139****6666', note: '如我迷糊或走失，请联系我女儿，万分感谢。' },
    items: [
      { id: uid(), title: '存折和银行卡', place: '卧室五斗柜第二层左侧铁盒', note: '仅家属留存备查' },
      { id: uid(), title: '医保卡与重疾险保单', place: '书房抽屉蓝色文件袋', note: '' }
    ]
  };
  return st;
}
