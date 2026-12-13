module.exports = function createEditions({ xml, clock, weekday, ease, IDS, LABELS, timelines, stepTrace }) {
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
  let cachedChromeKey = '', cachedHeaderChrome = '', cachedFooterChrome = '';

  return function frame(data, seconds, art) {
    const board = data.template === 'board';
    const [bg, panel, ink, muted, rule, accent] = board
      ? ['#e9f0e8', '#f8fbf5', '#112e27', '#395c51', '#bfd1c5', '#186349']
      : ['#101d33', '#172941', '#f1f5f9', '#b6c8db', '#344b65', '#91c9ff'];
    const palette = board ? ['#176b52', '#91520e', '#225e9c'] : ['#78e3b7', '#ffd28e', '#97bdff'];
    const quotes = data.quotes.filter(q => IDS.includes(q.id));
    const gold = data.quotes.find(q => q.id === 'GOLD_SCRAP_18');
    const [opening, transitionAt, logoAt] = timelines[data.template];
    const cash = quotes.find(q => q.id === 'USD');
    const leading = board ? cash : [...data.changes].sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent))[0];
    const hero = leading || quotes[0];
    const change = data.changes.find(q => q.id === hero.id);
    const direction = change?.percent > 0 ? 'الصعود' : 'التراجع';
    let body;

    function graph(x, y, w, h, elapsed) {
      const shown = board ? IDS : [hero.id];
      const prices = shown.flatMap(id => data.series[id].map(point => point.price));
      if (!prices.length) {
        return text(x + w / 2, y + h / 2, 32, 'لا توجد نقاط رصد موثّقة', muted, 700, 'middle');
      }
      const reveal = ease(elapsed / 1.65);
      const px = at => x + w * (at - data.minAt) / (data.maxAt - data.minAt);
      const high = board ? data.high : Math.max(...prices) + .05;
      const low = board ? data.low : Math.min(...prices) - .05;
      const py = price => y + h * (high - price) / (high - low);
      const grid = [0, .5, 1].map(fraction => {
        const row = y + h * fraction;
        const price = high - (high - low) * fraction;
        return line(`M${x} ${row}h${w}`, rule) + text(x + w + 108, row + 12, 34, price.toFixed(2), muted);
      }).join('');
      const traces = IDS.map((id, i) => {
        if (!shown.includes(id)) return '';
        const points = data.series[id];
        const trace = stepTrace(points, px, py, data.maxAt);
        const last = points.at(-1);
        return line(trace, palette[i], 9) + points.map(point =>
          `<circle cx="${px(point.at)}" cy="${py(point.price)}" r="4" fill="${palette[i]}"/>`).join('') +
          (last ? `<circle cx="${px(last.at)}" cy="${py(last.price)}" r="12" fill="${palette[i]}" opacity="0.22"/>` : '');
      }).join('');
      const label = day.format(data.minAt) === day.format(data.now)
        ? clock : at => day.format(at) + ' · ' + clock(at);
      return grid + `<clipPath id="history">${rect(x - 5, y - 8, (w + 10) * reveal, h + 16, '#fff')}</clipPath><g clip-path="url(#history)">${traces}</g>` +
        text(x, y + h + 48, 31, label(data.minAt), muted, 400, 'start') +
        text(x + w, y + h + 48, 31, label(data.now), muted) +
        shown.map((id, i) => data.series[id].length ? text(x + w + 103 - 247 * i, y - 58, 35, LABELS[id], palette[IDS.indexOf(id)], 700) : '').join('');
    }

    if (seconds >= logoAt) {
      const zoom = ease((seconds - logoAt) / .78);
      body = rect(310, 462, 460, 460, panel, board ? 54 : 230) +
        enter(`<svg x="355" y="505" width="370" height="370" viewBox="250 200 1500 1500"><image width="2000" height="2000" href="data:image/png;base64,${art.logo}"/></svg>` +
          text(540, 1040, 71, 'مؤشر الدينار', ink, 700, 'middle') +
          text(540, 1126, 43, 'تابعنا لأسعار السوق كل يوم', accent, 700, 'middle') +
          text(540, 1245, 32, 'facebook.com/libyaindex', muted, 700, 'middle'), seconds - logoAt, 0, 32) +
        line(`M${540 - 180 * zoom} 1210H${540 + 180 * zoom}`, rule, 4);
    } else if (seconds < opening) {
      const reveal = ease(seconds / .4);
      const trend = change && Math.abs(change.percent) >= .005;
      const trendColor = change?.percent < 0 ? (board ? '#9d3432' : '#ff9c91') : (board ? '#176b52' : '#78e3b7');
      body = rect(92, 420, 842, 833, panel, board ? 28 : 4) +
        rect(92, 420, 842 * reveal, 9, accent) +
        text(880, 596, 68, LABELS[hero.id], ink, 700) +
        enter(text(880, 865, 177, hero.price.toFixed(2), ink, 700) +
          text(880, 954, 49, 'دينار ليبي لكل وحدة', muted), seconds + .15, 0, 35) +
        (trend ? line(change.percent > 0 ? 'M153 1071V1037 M140 1050l13-13 13 13' : 'M153 1037V1071 M140 1058l13 13 13-13', trendColor, 6) +
          text(179, 1070, 52, Math.abs(change.percent).toFixed(2) + '%', trendColor, 700, 'start') : '') +
        (trend ? text(880, 1070, 31, 'مقارنة بأول رصد اليوم', muted) : '') +
        text(880, 1158, 39, trend ? 'هل يستمر ' + direction + ' غدًا؟' : 'كيف تحرك السوق؟', ink, 700);
    } else if (board && seconds < transitionAt) {
      const local = seconds - opening;
      body = text(914, 423, 74, 'أحدث الأسعار', ink, 700) +
        text(914, 495, 34, 'دينار ليبي لكل وحدة من العملة', muted);
      body += quotes.map((q, i) => {
        const y = 566 + i * 182;
        return enter(rect(92, y, 842, 159, panel, board ? 28 : 4) + rect(901, y + 37, 7, 72, palette[IDS.indexOf(q.id)], 3) +
          text(871, y + 96, 44, LABELS[q.id], ink, 700) +
          text(119, y + 101, 83, q.price.toFixed(2), ink, 700, 'start'), local - i * .10, board ? 52 : 0, board ? 0 : 32);
      }).join('');
      if (gold) {
        const y = 603 + quotes.length * 182;
        body += enter(text(914, y, 33, 'ذهب كسر 18 · ' + gold.price.toFixed(2) + ' د.ل للجرام', muted), local - .38);
      }
    } else if (!board && seconds >= transitionAt) {
      const local = seconds - transitionAt;
      body = rect(92, 408, 842, 815, panel, 12) +
        text(882, 555, 66, 'ما الذي تغيّر اليوم؟', ink, 700) +
        text(882, 652, 42, LABELS[hero.id], accent, 700) +
        enter(text(882, 840, 137, hero.price.toFixed(2), ink, 700) +
          text(882, 908, 41, 'دينار ليبي لكل وحدة', muted), local) +
        (change ? enter(text(882, 1070, 39, 'أول رصد اليوم ' + change.firstPrice.toFixed(2) + ' د.ل', muted), local - .15)
          : text(882, 1070, 37, 'لا تتوفر قراءة سابقة مؤكدة اليوم', muted)) +
        text(902, 1400, 39, 'هل لاحظت حركة مماثلة في مدينتك؟', ink, 700);
    } else {
      const local = seconds - (board ? transitionAt : opening);
      body = rect(board ? 70 : 0, 346, board ? 890 : 1080, 1140, panel, board ? 24 : 0) +
        text(909, 509, 75, board ? 'حركة السوق' : 'كيف تحرّك السعر؟', ink, 700) +
        text(909, 583, 34, board ? 'دينار ليبي لكل وحدة · مقياس مشترك' : 'حركة سعر واحد · دينار ليبي لكل وحدة', muted) +
        graph(112, 790, 696, 480, local) +
        text(909, 1419, 31, 'يمتد آخر سعر مرصود حتى يظهر تحديث جديد', muted);
    }
    const chromeKey = `${data.template}|${data.now}|${data.demo ? '1' : '0'}`;
    if (chromeKey !== cachedChromeKey) {
      cachedChromeKey = chromeKey;
      cachedHeaderChrome = `${rect(0, 0, 1080, 1920, bg)}${rect(0, 0, 1080, 14, accent)}
        ${text(914, 223, 40, 'مؤشر الدينار', ink, 700)}
        ${text(92, 180, 30, weekday(data.now), muted, 700, 'start')}
        ${text(92, 222, 29, date.format(data.now), muted, 700, 'start')}
        ${line('M92 271H934', rule)}`;
      cachedFooterChrome = `${text(914, 1720, 26, 'السوق الموازي · أسعار استرشادية', muted)}
        ${data.demo ? text(92, 1720, 26, 'بيانات تجريبية', muted, 700, 'start') : ''}`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><g font-family="thmanyah sans">
      ${cachedHeaderChrome}${body}${cachedFooterChrome}
    </g></svg>`;
  };
};
