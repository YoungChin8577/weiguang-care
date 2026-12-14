'use strict';
/* ============ 原生 App 桥接（Capacitor 7 · 浏览器环境下安全静默降级） ============ */
const MED_NOTIFY_CHANNEL = 'med-reminder';
const MED_NOTIFY_BASE = 100000;
const DATE_NOTIFY_BASE = 1000000000;
const NOTIFY_HORIZON_DAYS = 35;
let _nativeInited = false;
let _lastBackAt = 0;
let _lastMedSyncFp = '';
let _medSyncTimer = null;

function isNativeApp() {
  try {
    return !!(typeof window !== 'undefined' && window.Capacitor &&
      typeof window.Capacitor.isNativePlatform === 'function' &&
      window.Capacitor.isNativePlatform());
  } catch (_) { return false; }
}

function capPlugin(name) {
  try {
    return (typeof window !== 'undefined' && window.Capacitor &&
      window.Capacitor.Plugins && window.Capacitor.Plugins[name]) || null;
  } catch (_) { return null; }
}

function _utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(String(str == null ? '' : str));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

/* ---------- 1) 原生系统导出与分享（JSON / CSV / 图片） ---------- */
async function nativeExportFile(name, content, mime) {
  const fs = capPlugin('Filesystem');
  const share = capPlugin('Share');
  if (!fs || !share) return false;
  try {
    let payload = content;
    if (mime === 'text/csv' && typeof payload === 'string' && !payload.startsWith('\ufeff')) {
      payload = '\ufeff' + payload;
    }
    const safeName = String(name || ('export-' + Date.now())).replace(/[\\/:*?"<>|]/g, '_');
    const path = 'exports/' + safeName;
    await fs.writeFile({
      path,
      data: _utf8ToBase64(payload),
      directory: 'CACHE',
      recursive: true
    });
    const uriRes = await fs.getUri({ directory: 'CACHE', path });
    await share.share({
      title: safeName,
      files: [uriRes.uri],
      dialogTitle: '保存或分享 ' + safeName
    });
    return true;
  } catch (err) {
    if (/cancel/i.test(String(err && err.message))) return true;
    toast('原生导出失败，可尝试复制纯文本备用', 'warn');
    return false;
  }
}

async function nativeShareDataUrl(name, dataUrl) {
  const fs = capPlugin('Filesystem');
  const share = capPlugin('Share');
  if (!fs || !share || typeof dataUrl !== 'string') return false;
  try {
    const m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
    if (!m) return false;
    const ext = (m[1].split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '') || 'png';
    const base = String(name || 'image').replace(/[\\/:*?"<>|]/g, '_');
    const safeName = base.endsWith('.' + ext) ? base : (base + '.' + ext);
    const path = 'exports/' + safeName;
    await fs.writeFile({ path, data: m[2], directory: 'CACHE', recursive: true });
    const uriRes = await fs.getUri({ directory: 'CACHE', path });
    await share.share({ title: safeName, files: [uriRes.uri], dialogTitle: '保存或分享图片' });
    return true;
  } catch (err) {
    if (/cancel/i.test(String(err && err.message))) return true;
    toast('分享图片失败', 'warn');
    return false;
  }
}

/* ---------- 2) 原生打印与另存为 PDF ---------- */
function _wrapPrintableHtml(html, title) {
  return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">' +
    '<title>' + esc(title || '微光同行护理台') + '</title>' +
    '<style>@page{size:auto;margin:12mm}' +
    'body{font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#111827;font-size:14px;line-height:1.65;margin:0;padding:12px}' +
    '.prt-brand{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:8px;background:#e2f2ef;color:#0a5f52;font-size:12px;margin-bottom:10px}' +
    '.prt-brand-l{display:inline-flex;align-items:center;gap:6px}' +
    '.prt-title{text-align:center;font-size:20px;font-weight:800;margin-bottom:12px;color:#0e7c6b}' +
    '.prt-sec{font-size:14px;font-weight:700;margin:14px 0 4px;border-bottom:1px solid #6b7280;padding-bottom:2px;color:#115e59}' +
    '.prt-row{border-bottom:1px solid #d1d5db;padding:7px 2px;display:flex;justify-content:space-between;gap:12px;font-size:14px}' +
    '.prt-row span{color:#4b5563;flex:none}.prt-row b{text-align:right}' +
    '.prt-tip{margin-top:14px;font-size:12px;color:#4b5563;line-height:1.7}' +
    '</style></head><body>' + html + '</body></html>';
}

async function nativePrintHtml(html, title) {
  const fullHtml = _wrapPrintableHtml(html, title);
  const np = capPlugin('NativePrint');
  if (np && typeof np.printHtml === 'function') {
    try {
      await np.printHtml({ title: title || '微光同行护理台', html: fullHtml });
      return true;
    } catch (err) {
      if (/cancel/i.test(String(err && err.message))) return true;
    }
  }
  return nativeExportFile((title || '微光同行') + '.html', fullHtml, 'text/html');
}

/* ---------- 3) 本地定时吃药提醒引擎（可独立单测） ---------- */
function _hashNotifId(str, used, base) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let id = (base || MED_NOTIFY_BASE) + (Math.abs(h >>> 0) % 800000000);
  while (used.has(id)) id++;
  used.add(id);
  return id;
}

function buildMedNotificationPlan(meds, today, horizonDays, nowHm) {
  const t = today || (typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10));
  const days = Math.max(1, +horizonDays || NOTIFY_HORIZON_DAYS);
  const nowStr = nowHm || (typeof nowTime === 'function' ? nowTime() : '00:00');
  const used = new Set();
  const plan = [];

  for (const m of (meds || [])) {
    if (!m) continue;
    const paused = typeof medPaused === 'function'
      ? medPaused(m)
      : !!(m.active === false || (m.cycle && m.cycle.mode === 'pause'));
    if (paused) continue;

    const times = (m.times || []).filter(x => /^\d{2}:\d{2}$/.test(String(x || '').trim()));
    if (!times.length) continue;

    /* 锁屏隐私：只提示药名、剂量和医嘱，绝不出现患者姓名 */
    const title = '💊 服药时间到：' + (m.name || '按时服药');
    const body = [m.dose || '', m.purpose || '请按医嘱按时服用，并在护理台打卡'].filter(Boolean).join(' · ');
    const isCycle = !!(m.cycle && m.cycle.start && m.cycle.mode && m.cycle.mode !== 'daily' && m.cycle.mode !== 'pause');

    if (!isCycle) {
      for (const hm of times) {
        const [hh, mm] = hm.split(':').map(Number);
        plan.push({
          id: _hashNotifId('daily|' + m.id + '|' + hm, used),
          kind: 'daily',
          medId: m.id,
          time: hm,
          hour: hh,
          minute: mm,
          title,
          body
        });
      }
      continue;
    }

    for (let d = 0; d < days; d++) {
      const dt = addDays(t, d);
      let ci = null;
      if (typeof medCycleInfo === 'function') {
        ci = medCycleInfo(m, dt);
      } else {
        const el = daysBetween(m.cycle.start, dt) + 1;
        if (el >= 1) {
          const on = +m.cycle.on || 5, off = +(m.cycle.off || 0), len = Math.max(1, on + off);
          ci = { on: (((el - 1) % len) + 1) <= on };
        }
      }
      if (!ci || !ci.on) continue;
      for (const hm of times) {
        if (d === 0 && hm <= nowStr) continue;
        const [hh, mm] = hm.split(':').map(Number);
        plan.push({
          id: _hashNotifId('cyc|' + m.id + '|' + dt + '|' + hm, used),
          kind: 'cycle',
          medId: m.id,
          date: dt,
          time: hm,
          hour: hh,
          minute: mm,
          title,
          body
        });
      }
    }
  }
  return plan;
}

function _nextOccurForDate(d, t) {
  if (!d || !d.date || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return null;
  const rp = d.repeat || 'none';
  if (rp === 'none') return d.date;
  if (rp === 'yearly' && typeof addMonthsClamped === 'function') {
    const ty = +t.slice(0, 4), sy = +d.date.slice(0, 4);
    let cand = addMonthsClamped(d.date, (ty - sy) * 12);
    if (cand < t) cand = addMonthsClamped(d.date, (ty - sy + 1) * 12);
    return cand;
  }
  if (rp === 'monthly' && typeof addMonthsClamped === 'function') {
    const ty = +t.slice(0, 4), tm = +t.slice(5, 7), sy = +d.date.slice(0, 4), sm = +d.date.slice(5, 7);
    const diffM = Math.max(0, (ty - sy) * 12 + (tm - sm));
    let cand = addMonthsClamped(d.date, diffM);
    if (cand < t) cand = addMonthsClamped(d.date, diffM + 1);
    return cand;
  }
  if (rp === 'cycle') {
    const cd = Math.max(1, +d.cycleDays || 28);
    const el = daysBetween(d.date, t);
    const k = Math.max(0, Math.ceil(el / cd));
    return addDays(d.date, k * cd);
  }
  return d.date;
}

function buildDateNotificationPlan(dates, today, horizonDays, nowHm) {
  const t = today || (typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10));
  const days = Math.max(1, +horizonDays || NOTIFY_HORIZON_DAYS);
  const nowStr = nowHm || (typeof nowTime === 'function' ? nowTime() : '00:00');
  const pName = (typeof S !== 'undefined' && S && S.patient && S.patient.name) ? String(S.patient.name).trim() : '';
  const scrub = s => {
    const raw = String(s || '');
    return pName ? raw.split(pName).join('患者') : raw;
  };
  const used = new Set();
  const plan = [];
  for (const d of (dates || [])) {
    if (!d || !d.title) continue;
    const occ = _nextOccurForDate(d, t);
    if (!occ) continue;
    const gap = daysBetween(t, occ);
    if (gap < 0 || gap >= days) continue;
    const safeTitle = scrub(d.title);
    const safeNote = scrub(d.note || '').slice(0, 56);
    if (gap > 0 || '09:00' > nowStr) {
      plan.push({
        id: _hashNotifId('date0|' + (d.id || safeTitle) + '|' + occ, used, DATE_NOTIFY_BASE),
        kind: 'date', date: occ, time: '09:00', hour: 9, minute: 0,
        title: '📅 护理节点提醒：' + safeTitle,
        body: safeNote || '今日重要复查或治疗节点，请核对「今日/重要日期」安排'
      });
    }
    if (gap >= 1) {
      const pre = addDays(occ, -1);
      if (pre > t || '09:00' > nowStr) {
        plan.push({
          id: _hashNotifId('date1|' + (d.id || safeTitle) + '|' + occ, used, DATE_NOTIFY_BASE),
          kind: 'date', date: pre, time: '09:00', hour: 9, minute: 0,
          title: '📅 明日节点预告：' + safeTitle,
          body: '明天（' + occ + '）有重要安排，请提前核对病历资料或检查注意'
        });
      }
    }
  }
  return plan;
}

function _medsFingerprint() {
  if (typeof S === 'undefined' || !S) return '';
  return JSON.stringify({
    d: typeof todayStr === 'function' ? todayStr() : '',
    on: !!(S.settings && S.settings.medNotify),
    meds: (S.meds || []).map(m => [m.id, m.name, m.dose, m.purpose, m.active, m.times, m.cycle]),
    dates: (S.dates || []).map(x => [x.id, x.title, x.date, x.repeat, x.cycleDays])
  });
}

function scheduleNativeMedSync() {
  if (!isNativeApp() || typeof S === 'undefined' || !S) return;
  const fp = _medsFingerprint();
  if (fp === _lastMedSyncFp) return;
  clearTimeout(_medSyncTimer);
  _medSyncTimer = setTimeout(() => { syncMedNotifications(true); }, 900);
}

async function _clearScheduledMedNotifs(ln) {
  try {
    const pend = await ln.getPending();
    const old = (pend && pend.notifications || []).filter(n => n && n.id >= MED_NOTIFY_BASE);
    if (old.length) await ln.cancel({ notifications: old.map(n => ({ id: n.id })) });
  } catch (_) { }
}

async function syncMedNotifications(silent) {
  const ln = capPlugin('LocalNotifications');
  if (!ln) { if (!silent) toast('仅安卓 App 内支持原生闹钟提醒', 'warn'); return 0; }
  try {
    const enabled = !!(typeof S !== 'undefined' && S && S.settings && S.settings.medNotify);
    if (!enabled) {
      await _clearScheduledMedNotifs(ln);
      _lastMedSyncFp = _medsFingerprint();
      if (!silent) toast('已关闭定时吃药与复查提醒');
      return 0;
    }

    let perm = await ln.checkPermissions();
    if (perm.display !== 'granted') perm = await ln.requestPermissions();
    if (perm.display !== 'granted') {
      if (!silent) toast('请在系统设置中允许本应用发送通知，才能准点提醒吃药', 'warn');
      return 0;
    }
    try {
      await ln.createChannel({
        id: MED_NOTIFY_CHANNEL,
        name: '按时吃药提醒',
        description: '微光同行护理台每日及周期服药与重要复查提醒',
        importance: 4,
        visibility: 1,
        vibration: true
      });
    } catch (_) { }

    await _clearScheduledMedNotifs(ln);
    _lastMedSyncFp = _medsFingerprint();

    const t = todayStr(), hm = nowTime();
    const medPlan = buildMedNotificationPlan(S.meds || [], t, NOTIFY_HORIZON_DAYS, hm);
    const datePlan = buildDateNotificationPlan(S.dates || [], t, NOTIFY_HORIZON_DAYS, hm);
    const plan = medPlan.concat(datePlan);
    if (!plan.length) {
      if (!silent) toast('当前没有开启中的在用药品时刻或近期复查节点', 'warn');
      return 0;
    }

    const notifications = plan.map(p => {
      if (p.kind === 'daily') {
        return {
          id: p.id, title: p.title, body: p.body,
          channelId: MED_NOTIFY_CHANNEL, smallIcon: 'ic_stat_care',
          schedule: { on: { hour: p.hour, minute: p.minute }, allowWhileIdle: true }
        };
      }
      const [yy, mo, dd] = p.date.split('-').map(Number);
      return {
        id: p.id, title: p.title, body: p.body,
        channelId: MED_NOTIFY_CHANNEL, smallIcon: 'ic_stat_care',
        schedule: { at: new Date(yy, mo - 1, dd, p.hour, p.minute, 0, 0), allowWhileIdle: true }
      };
    });
    await ln.schedule({ notifications });
    if (!silent) toast('已排程 ' + medPlan.length + ' 条吃药 + ' + datePlan.length + ' 条节点提醒（35天）✓');
    return notifications.length;
  } catch (err) {
    if (!silent) toast('设置吃药提醒失败：请核对系统通知权限', 'warn');
    return 0;
  }
}

async function checkExactAlarmSetting() {
  const ln = capPlugin('LocalNotifications');
  if (!ln || typeof ln.checkExactNotificationSetting !== 'function') return 'unknown';
  try {
    const res = await ln.checkExactNotificationSetting();
    return (res && res.exact_alarm) || 'unknown';
  } catch (_) { return 'unknown'; }
}

async function requestExactAlarmSetting() {
  const ln = capPlugin('LocalNotifications');
  if (!ln) { toast('仅安卓 App 内支持精确闹钟设置', 'warn'); return; }
  try {
    const st = await checkExactAlarmSetting();
    if (st === 'granted') { toast('系统「闹钟和提醒」精确权限已开启 ✓'); return; }
    if (typeof ln.changeExactNotificationSetting === 'function') {
      const after = await ln.changeExactNotificationSetting();
      toast(after && after.exact_alarm === 'granted' ? '精确闹钟权限已授权 ✓' : '建议开启精确闹钟，避免抗癫痫药延迟提醒', after && after.exact_alarm === 'granted' ? '' : 'warn');
    }
  } catch (_) { toast('请在系统应用权限中开启「闹钟和提醒」', 'warn'); }
}

async function testMedNotification() {
  const ln = capPlugin('LocalNotifications');
  if (!ln) { toast('仅安卓 App 内支持测试通知', 'warn'); return; }
  try {
    let perm = await ln.checkPermissions();
    if (perm.display !== 'granted') perm = await ln.requestPermissions();
    if (perm.display !== 'granted') { toast('请先授予通知权限', 'warn'); return; }
    try {
      await ln.createChannel({ id: MED_NOTIFY_CHANNEL, name: '按时吃药提醒', importance: 4, vibration: true });
    } catch (_) { }
    await ln.schedule({
      notifications: [{
        id: 99999,
        title: '💊 吃药提醒测试成功',
        body: '微光同行护理台通知通道正常，后续将按服药时刻准点提醒（锁屏仅显示药名不显示姓名）',
        channelId: MED_NOTIFY_CHANNEL,
        smallIcon: 'ic_stat_care',
        schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true }
      }]
    });
    toast('已发送测试提醒，3 秒后弹出通知');
  } catch (_) { toast('发送测试通知失败，请检查系统通知权限', 'warn'); }
}

/* ---------- 4) App 生命周期：状态栏与物理返回键 ---------- */
async function initNativeApp() {
  if (!isNativeApp() || _nativeInited) return;
  _nativeInited = true;

  const sb = capPlugin('StatusBar');
  if (sb) {
    try { await sb.setOverlaysWebView({ overlay: false }); } catch (_) { }
    try { await sb.setBackgroundColor({ color: '#0e7c6b' }); } catch (_) { }
    try { await sb.setStyle({ style: 'DARK' }); } catch (_) { }
  }

  const appPlg = capPlugin('App');
  if (appPlg && typeof appPlg.addListener === 'function') {
    appPlg.addListener('backButton', () => {
      const lb = $('#lb-ov');
      if (lb && lb.classList.contains('on')) { Actions.lbClose(); return; }
      if ($('#pcard')) { Actions.pcClose && Actions.pcClose(); return; }
      if ($('#soothe')) { Actions.soothClose && Actions.soothClose(); return; }
      const md = $('#modal-root');
      if (md && md.classList.contains('on')) { closeModal(); return; }
      if (current && current.view && current.view !== 'today') {
        if (prevHash && prevHash !== location.hash) history.back();
        else go('today');
        return;
      }
      const now = Date.now();
      if (now - _lastBackAt < 2000) { appPlg.exitApp(); }
      else { _lastBackAt = now; toast('再按一次返回键退出应用'); }
    });
    appPlg.addListener('appStateChange', st => {
      if (st && st.isActive) scheduleNativeMedSync();
    });
  }

  const lnPlg = capPlugin('LocalNotifications');
  if (lnPlg && typeof lnPlg.addListener === 'function') {
    try {
      lnPlg.addListener('localNotificationActionPerformed', () => { go('today'); });
    } catch (_) { }
  }

  if (typeof S !== 'undefined' && S && S.settings && S.settings.medNotify) {
    setTimeout(() => { syncMedNotifications(true); }, 1200);
  }
}
