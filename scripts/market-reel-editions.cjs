module.exports = function createEditions({ xml, clock, ease, IDS, LABELS, timelines }) {
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tripoli', day: '2-digit', month: '2-digit', year: 'numeric'
  });
  const day = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tripoli', day: '2-digit', month: '2-digit'
  });
  const rect = (x, y, w, h, color, r = 0) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`;
  const text = (x, y, size, value, fill, weight = 400, anchor = 'end') =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}">${xml(value)}</text>`;
  const line = (d, color, width = 2) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const enter = (body, elapsed, x = 0, y = 32) => {
    const p = ease(elapsed / .55);
    return `<g opacity="${p}" transform="translate(${x * (1 - p)} ${y * (1 - p)})">${body}</g>`;
  };

  return function frame(data, seconds, art) {
    const board = data.template === 'board';
    const [bg, panel, ink, muted, rule, accent] = board
      ? ['#e9f0e8', '#f8fbf5', '#112e27', '#395c51', '#bfd1c5', '#186349']
      : ['#101d33', '#172941', '#f1f5f9', '#b6c8db', '#344b65', '#91c9ff'];
    const palette = board ? ['#176b52', '#91520e', '#225e9c'] : ['#78e3b7', '#ffd28e', '#97bdff'];
    const pair = data.spread;
    const quotes = data.quotes.filter(q => IDS.includes(q.id));
    const gold = data.quotes.find(q => q.id === 'GOLD_SCRAP_18');
    const [transitionAt, spreadAt, logoAt] = timelines[data.template];
    let body;

    function graph(x, y, w, h, elapsed) {
      if (!IDS.some(id => data.series[id].length)) {
        return text(x + w / 2, y + h / 2, 32, 'لا توجد نقاط رصد موثّقة', muted, 700, 'middle');
      }
      const reveal = ease(elapsed / 2.4);
      const px = at => x + w * (at - data.minAt) / (data.maxAt - data.minAt);
      const py = price => y + h * (data.high - price) / (data.high - data.low);
      const grid = [0, .5, 1].map(fraction => {
        const row = y + h * fraction;
        const price = data.high - (data.high - data.low) * fraction;
        return line(`M${x} ${row}h${w}`, rule) + text(x + w + 72, row + 8, 25, price.toFixed(2), muted);
      }).join('');
      const traces = IDS.map((id, i) => {
        const points = data.series[id];
        const trace = points.map((point, j) => j && point.at - points[j - 1].at <= 10800000
          ? `H${px(point.at)} V${py(point.price)}` : `M${px(point.at)} ${py(point.price)}`).join(' ');
        return line(trace, palette[i], 5) + points.map(point =>
          `<circle cx="${px(point.at)}" cy="${py(point.price)}" r="4" fill="${palette[i]}"/>`).join('');
      }).join('');
      const lastAt = Math.max(...IDS.flatMap(id => data.series[id].slice(-1).map(point => point.at)));
      const label = day.format(data.minAt) === day.format(lastAt)
        ? clock : at => day.format(at) + ' · ' + clock(at);
      return grid + `<clipPath id="history">${rect(x - 5, y - 8, (w + 10) * reveal, h + 16, '#fff')}</clipPath><g clip-path="url(#history)">${traces}</g>` +
        text(x, y + h + 42, 24, label(data.minAt), muted, 400, 'start') +
        (lastAt > data.minAt ? text(x + w, y + h + 42, 24, label(lastAt), muted) : '') +
        IDS.map((id, i) => text(x + w + 72 - 258 * i, y - 58, 30, LABELS[id], palette[i], 700)).join('');
    }

    function spread(y) {
      const title = text(888, y + 54, 38, 'فرق الكاش والصكوك', ink, 700);
      if (!pair) return title + text(888, y + 108, 29, 'لا توجد لقطة مشتركة حديثة', muted);
      const direction = pair.amount > 0 ? 'الصكوك أعلى' : pair.amount < 0 ? 'الكاش أعلى' : 'السعر متساوٍ';
      return title + text(888, y + 112, 30, direction + ' · رصد مشترك', muted) +
        text(116, y + 69, 65, Math.abs(pair.amount).toFixed(2), accent, 700, 'start') +
        text(116, y + 111, 28, 'د.ل لكل دولار', muted, 400, 'start');
    }

    if (seconds >= logoAt) {
      const zoom = ease((seconds - logoAt) / .78);
      body = rect(310, 462, 460, 460, panel, board ? 54 : 230) +
        enter(`<svg x="355" y="505" width="370" height="370" viewBox="250 200 1500 1500"><image width="2000" height="2000" href="data:image/png;base64,${art.logo}"/></svg>` +
          text(540, 1040, 71, 'مؤشر الدينار', ink, 700, 'middle') +
          text(540, 1126, 37, 'facebook.com/libyaindex', accent, 700, 'middle'), seconds - logoAt, 0, 32) +
        line(`M${540 - 180 * zoom} 1210H${540 + 180 * zoom}`, rule, 4);
    } else if (board) {
      body = text(914, 387, 74, 'أسعار اليوم', ink, 700) +
        text(914, 447, 33, 'دينار ليبي لكل وحدة من العملة', muted);
      body += quotes.map((q, i) => {
        const y = 500 + i * 159;
        return enter(rect(92, y, 842, 146, panel, 28) + rect(901, y + 37, 7, 72, palette[IDS.indexOf(q.id)], 3) +
          text(871, y + 68, 39, LABELS[q.id], ink, 700) + text(871, y + 114, 27, clock(q.at), muted) +
          text(119, y + 101, 83, q.price.toFixed(2), ink, 700, 'start'), seconds - i * .12, 52, 0);
      }).join('');
      if (gold) {
        const y = 549 + quotes.length * 159;
        body += enter(text(914, y, 30, 'ذهب كسر 18 · ' + gold.price.toFixed(2) + ' د.ل للجرام', muted), seconds - .55);
      }
      if (seconds >= transitionAt) body += enter(line('M92 1059H934', rule) +
        text(914, 1135, 46, 'تتبّع حركة السوق', ink, 700) +
        graph(112, 1241, 714, 186, seconds - transitionAt - .1), seconds - transitionAt);
      if (seconds >= spreadAt) body += enter(spread(1510), seconds - spreadAt);
    } else if (seconds < transitionAt) {
      body = rect(0, 315, 1080, 1140, panel) +
        text(915, 493, 75, 'حركة السوق', ink, 700) +
        text(915, 559, 33, 'دينار ليبي لكل وحدة · مقياس مشترك', muted) +
        graph(115, 790, 710, 445, seconds - .4);
    } else {
      const local = seconds - transitionAt;
      body = rect(0, 315, 1080, 390, panel) +
        enter(text(915, 477, 75, 'ملخص الأسعار', ink, 700) +
          text(915, 548, 31, 'دينار ليبي لكل وحدة من العملة', muted), local, 0, 52);
      body += quotes.map((q, i) => {
        const y = 817 + i * 155;
        return enter(line(`M92 ${y + 69}H934`, rule) +
          text(914, y, 39, LABELS[q.id], palette[IDS.indexOf(q.id)], 700) +
          text(914, y + 47, 28, clock(q.at), muted) +
          text(93, y + 20, 76, q.price.toFixed(2), ink, 700, 'start'), local - i * .14);
      }).join('');
      if (gold) body += enter(text(914, 853 + quotes.length * 155, 30,
        'ذهب كسر 18 · ' + gold.price.toFixed(2) + ' د.ل للجرام', muted), local - .55);
      body += enter(rect(92, 1430, 842, 162, panel, 14) + spread(1443), seconds - spreadAt, 0, 50);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><g font-family="thmanyah sans">
      ${rect(0, 0, 1080, 1920, bg)}${rect(0, 0, 1080, 14, accent)}
      ${text(914, 223, 40, 'مؤشر الدينار', ink, 700)}
      ${text(92, 222, 29, date.format(data.now), muted, 700, 'start')}
      ${line('M92 271H934', rule)}${body}
      ${text(914, 1720, 26, 'السوق الموازي · أسعار استرشادية', muted)}
      ${data.demo ? text(92, 1720, 26, 'بيانات تجريبية', muted, 700, 'start') : ''}
    </g></svg>`;
  };
};
