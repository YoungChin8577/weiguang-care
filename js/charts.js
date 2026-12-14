'use strict';
/* ============ 轻量 SVG 图表 ============ */
function svgLineChart(pts, ref, unit) {
  if (!pts.length) return '';
  const W = 360, H = 190, L = 40, R = 10, T = 16, B = 26;
  const vals = pts.map(p => p.y);
  const cand = vals.slice();
  const hasRef = !!(ref && isFinite(ref.lo) && isFinite(ref.hi) && !ref.noRefBand);
  if (hasRef) { cand.push(ref.lo, ref.hi); }
  let ymin = Math.min(...cand), ymax = Math.max(...cand);
  if (ymin === ymax) { ymin -= 1; ymax += 1; }
  const pad = (ymax - ymin) * 0.15;
  ymin -= pad; ymax += pad;
  const X = i => L + (W - L - R) * (pts.length === 1 ? 0.5 : i / (pts.length - 1));
  const Y = v => T + (H - T - B) * (1 - (v - ymin) / (ymax - ymin));
  let band = '', reflines = '';
  if (hasRef) {
    const yTop = Y(Math.min(ref.hi, ymax)), yBot = Y(Math.max(ref.lo, ymin));
    band = '<rect x="' + L + '" y="' + yTop.toFixed(1) + '" width="' + (W - L - R) + '" height="' + Math.max(2, yBot - yTop).toFixed(1) + '" fill="rgba(22,163,74,.09)"/>';
    reflines = '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(ref.hi).toFixed(1) + '" y2="' + Y(ref.hi).toFixed(1) + '" stroke="#16a34a" stroke-dasharray="4 3" stroke-width="1"/>' +
      '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(ref.lo).toFixed(1) + '" y2="' + Y(ref.lo).toFixed(1) + '" stroke="#16a34a" stroke-dasharray="4 3" stroke-width="1"/>' +
      '<text x="' + (L + 3) + '" y="' + (Y(ref.hi) - 3).toFixed(1) + '" font-size="8.5" fill="#16a34a">上限 ' + ref.hi + '</text>' +
      '<text x="' + (L + 3) + '" y="' + (Y(ref.lo) + 10).toFixed(1) + '" font-size="8.5" fill="#16a34a">下限 ' + ref.lo + '</text>';
  }
  const dAttr = pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(p.y).toFixed(1)).join(' ');
  const linePath = pts.length >= 2
    ? '<path d="' + dAttr + '" fill="none" stroke="#0e7c6b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'
    : '';
  const dots = pts.map((p, i) => {
    const lv = p.level || 'ok';
    const c = lv === 'danger' ? '#dc2626' : lv === 'warn' ? '#d97706' : lv === 'info' ? '#f59e0b' : '#16a34a';
    return '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="4.5" fill="#fff" stroke="' + c + '" stroke-width="2.5"/>' +
      '<text x="' + X(i).toFixed(1) + '" y="' + (Y(p.y) - 9).toFixed(1) + '" font-size="9" font-weight="700" fill="' + c + '" text-anchor="middle">' + p.y + '</text>';
  }).join('');
  const xl = pts.map((p, i) => {
    if (pts.length > 6 && i % Math.ceil(pts.length / 6) !== 0 && i !== pts.length - 1) return '';
    return '<text x="' + X(i).toFixed(1) + '" y="' + (H - 8) + '" font-size="9" text-anchor="middle" fill="#9ca3af">' + esc(p.x) + '</text>';
  }).join('');
  const yTopLab = '<text x="' + (L - 5) + '" y="' + (T + 6) + '" font-size="9" text-anchor="end" fill="#9ca3af">' + ymax.toFixed(ymax < 10 ? 1 : 0) + '</text>' +
    '<text x="' + (L - 5) + '" y="' + (H - B) + '" font-size="9" text-anchor="end" fill="#9ca3af">' + ymin.toFixed(ymin < 10 ? 1 : 0) + '</text>';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto">' + band + reflines +
    '<line x1="' + L + '" x2="' + L + '" y1="' + T + '" y2="' + (H - B) + '" stroke="#e5e7eb"/>' +
    '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '" stroke="#e5e7eb"/>' +
    linePath + dots + xl + yTopLab + '</svg>';
}
function svgBarChart(pairs) {
  if (!pairs.length) return '';
  const max = Math.max(...pairs.map(p => p.value));
  return pairs.map(p => {
    const w = max > 0 ? Math.max(2, Math.round(p.value / max * 100)) : 0;
    return '<div class="hbar"><span class="lb2">' + esc(p.label) + '</span><div class="tr"><div class="fi" style="width:' + w + '%"></div></div><span class="vl">¥' + p.value.toLocaleString('zh-CN', { maximumFractionDigits: 0 }) + '</span></div>';
  }).join('');
}
