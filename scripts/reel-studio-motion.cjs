module.exports = function studioFrame({ xml, ease, stepTrace }, data, time, art) {
  const s = data.studio;
  const style = s.style === 'chart' && !s.points.length ? 'cards' : s.style;
  const out = time >= data.duration - 3, hook = time < 3;
  const reveal = ease((time - (hook ? 0 : out ? data.duration - 3 : 3)) / .65);
  const green = '#71F4C0', gold = '#F3CF80', white = '#FCFBF3';
  const text = (value, x, y, size, options = {}) =>
    `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${options.align || 'middle'}" fill="${options.color || white}" font-weight="${options.weight || 700}" direction="${options.ltr ? 'ltr' : 'rtl'}">${xml(value)}</text>`;
  const split = (value, limit = 22) => {
    const lines = [];
    let line = '';
    for (const word of value.split(/\s+/)) {
      if (line && line.length + word.length >= limit) { lines.push(line); line = ''; }
      line += (line ? ' ' : '') + word;
    }
    return [...lines, line];
  };
  const title = (value, y, color = white) => split(value).map((line, i) => text(line, 540, y + i * 108, 79, { color })).join('');
  const logo = (x, y, width) =>
    `<image x="${x}" y="${y}" width="${width}" height="${width}" href="data:image/png;base64,${art.logo}"/>`;
  let body;
  if (hook) {
    const radius = 137, scale = Math.max(.35, ease(time / 1.4)), x = s.points.length ? 455 : 540, y = 1060;
    const points = s.points;
    let opening = '';
    if (points.length > 1) {
      const start = points[0].at, span = points.at(-1).at - start;
      const lo = Math.min(...points.map(p => p.price)), hi = Math.max(...points.map(p => p.price));
      const px = at => Math.round(150 + 780 * (at - start) / Math.max(span, 1));
      const py = price => Math.round(1175 - 270 * (.16 + .68 * (price - lo) / Math.max(hi - lo, .02)));
      opening = `<defs><clipPath id="opening"><rect x="145" y="848" width="${Math.round(790 * ease(time / 2.4))}" height="355"/></clipPath></defs><path d="${stepTrace(points, px, py, points.at(-1).at)}" stroke="${green}" stroke-width="8" fill="none" opacity=".75" clip-path="url(#opening)"/>`;
    }
    body = `${opening}<g transform="translate(0 ${Math.round((1 - reveal) * 40)})">${title(s.title, 565)}</g>
    <g transform="translate(${x} ${y}) scale(${scale} 1)">
      <circle r="${radius + 31}" fill="#e5bd6b" opacity=".13"/><circle r="${radius}" fill="url(#coin)" stroke="${gold}" stroke-width="7"/>
      <circle r="110" fill="none" stroke="#5b4018" stroke-width="4" stroke-dasharray="4 9"/>
      ${text('$', 0, 48, 140, { ltr: true, color: '#382809' })}
    </g>${text('السوق الموازي', 540, 1360, 47, { color: green })}`;
  } else if (out) {
    body = logo(416, 438, 248) + title('مؤشر الدينار', 805, gold) +
      split(s.cta, 31).map((line, i) => text(line, 540, 1010 + i * 66, 49)).join('') +
      text('dollar-price-qp14.onrender.com', 540, 1245, 38, { ltr: true, color: green });
  } else if (style === 'chart') {
    const points = s.points;
    const min = Math.min(...points.map(p => p.price)), max = Math.max(...points.map(p => p.price)), pad = Math.max((max - min) * .18, .016);
    const first = points[0].at, duration = Math.max(points.at(-1).at - first, 1);
    const x = at => Math.round(158 + 680 * (at - first) / duration);
    const y = price => Math.round(1100 - 430 * (price - min + pad) / (max - min + 2 * pad));
    const trace = stepTrace(points, x, y, points.at(-1).at);
    const cut = Math.round(690 * ease((time - 3.65) / 2.8));
    body = `${text('حركة السعر', 540, 489, 68, { color: gold })}
      <rect x="110" y="552" width="860" height="640" rx="32" fill="#082b25" stroke="#24564a" stroke-width="2"/>
      ${[670, 815, 960, 1105].map(k => `<path d="M150 ${k}H916" stroke="#426c60" stroke-width="2"/>`).join('')}
      ${text(max.toFixed(2), 899, 657, 36, { color: green, ltr: true })}
      ${text(min.toFixed(2), 899, 1148, 36, { color: green, ltr: true })}
      <defs><clipPath id="trace"><rect x="139" y="560" width="${cut + 23}" height="620"/></clipPath></defs>
      <g clip-path="url(#trace)"><path d="${trace}" fill="none" stroke="${green}" stroke-width="10" stroke-linejoin="round"/>
      ${points.length <= 20 ? points.map(p => `<circle cx="${x(p.at)}" cy="${y(p.price)}" r="7" fill="${gold}"/>`).join('') : ''}</g>
      ${s.lines.slice(0, 2).map((item, i) => text(item.label, 742, 1295 + i * 95, 41) + text(item.value, 284, 1295 + i * 95, 48, { color: gold })).join('')}`;
  } else {
    const rank = style === 'rank';
    const heading = rank ? 'تحرّك السوق' : s.id === 'wallet' ? 'حساب بالدينار' : s.id === 'site' ? 'ماذا تجد في الموقع؟' : 'الأرقام المرصودة';
    const secondPage = s.id === 'wallet' && time >= 8.5;
    const start = secondPage ? 8.5 : 3;
    const rows = s.id === 'wallet' ? s.lines.slice(secondPage ? 3 : 0, secondPage ? 6 : 3) : s.lines.slice(0, 4);
    body = text(heading, 540, 502, 70, { color: gold }) + rows.map((item, i) => {
      const p = ease((time - start - .14 * i) / .6), y = 590 + i * 182 + Math.round((1 - p) * 35);
      const change = Number.parseFloat(item.value);
      const color = rank && item.value.endsWith('%') && change < 0 ? '#FF9A91' : rank ? green : gold;
      const indicator = rank && item.value.endsWith('%') ? (change < 0 ? '−' : change > 0 ? '+' : '=') : '';
      return `<g opacity="${p}"><rect x="116" y="${y}" width="848" height="155" rx="${rank ? 12 : 40}" fill="#103d33" stroke="#366051" stroke-width="2"/>
        <rect x="930" y="${y + 29}" width="8" height="96" rx="4" fill="${color}"/>
        ${text(item.label, 720, y + 67, 42)}
        ${text(item.value, 347, y + 103, rank ? 64 : s.id === 'site' ? 36 : 56, { color, ltr: rank && item.value.endsWith('%') })}
        ${indicator ? text(indicator, 171, y + 100, 49, { color, ltr: true }) : ''}</g>`;
    }).join('');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920" font-family="thmanyah sans">
    <defs><radialGradient id="bg" cx=".18" cy=".28" r=".9">
      <stop stop-color="#124b3e"/><stop offset="1" stop-color="#051f1b"/>
    </radialGradient><linearGradient id="coin" x2=".8" y2="1">
      <stop stop-color="#fde1a1"/><stop offset="1" stop-color="#b58938"/>
    </linearGradient></defs>
    <rect width="1080" height="1920" fill="url(#bg)"/>
    <path d="M-250 1380L950 100M-180 1650L1030 365M510 2050L1330 1130" stroke="#c8e9d6" stroke-opacity=".065" stroke-width="2"/>
    ${logo(759, 205, 134)}${text(data.demo ? 'بيانات تجريبية' : 'مؤشر الدينار', 328, 276, 43, { color: green })}
    <path d="M125 357H955" stroke="#71988b" stroke-width="2"/>
    <path d="M125 357H${125 + Math.round(830 * (Math.floor(time * 2) / 2) / data.duration)}" stroke="${gold}" stroke-width="5"/>
    ${body}
    ${text(s.period.date, 540, 1444, 36, { color: '#b5d6c9', ltr: true })}
    ${s.period.weekday ? text(s.period.weekday, 785, 1444, 34, { color: '#b5d6c9' }) : ''}
    ${text(s.period.time, 540, 1497, 40, { color: '#b5d6c9', ltr: true })}
    </svg>`;
};
