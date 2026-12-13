module.exports = function createMotion({ xml, clock, weekday, tripoliDate, ease, IDS, LABELS, COLORS, timelines, stepTrace }) {
const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tripoli', day: '2-digit', month: '2-digit' });
const fullDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tripoli', day: '2-digit', month: '2-digit', year: 'numeric' });
const cachedLogos = {};
function frameSvg(data, seconds, art) {
  const ink = '#092f27', paper = '#f5f2e6', lime = '#cce884', gold = '#f4c672', white = '#f5faed';
  const text = (x,y,size,value,fill=ink,weight=400,anchor='end') =>
    '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+fill+'">'+xml(value)+'</text>';
  const box = (x,y,w,h,fill,rx=0) => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"/>';
  const line = (x,y,x2,y2,color,w=2,dash='') => '<path d="M'+x+' '+y+'L'+x2+' '+y2+'" stroke="'+color+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>';
  const cuts = timelines[data.template];
  const phase = cuts.filter(c => seconds >= c).length;
  const scene = phase;
  const t = seconds - ([0,...cuts][phase]);
  const move = (delay,body,dx=0,dy=46) => {
    const p = ease((t-delay)/.58);
    return '<g opacity="'+p+'" transform="translate('+dx*(1-p)+' '+dy*(1-p)+')">'+body+'</g>';
  };
  const dark = scene === 0 || scene === 2 || scene === 4;
  const fg = dark ? white : ink;
  const muted = dark ? '#b4cfc2' : '#405d50';
  const bg = [ink,paper,'#092c29','#dfe8bd',ink][scene];
  if (!cachedLogos[art.logo]) {
    cachedLogos[art.logo] = '<svg x="842" y="202" width="86" height="86" viewBox="250 200 1500 1500"><image width="2000" height="2000" href="data:image/png;base64,'+art.logo+'"/></svg>';
  }
  const logo = cachedLogos[art.logo];
  const quote = id => data.quotes.find(q => q.id === id);
  const goldQuote = quote('GOLD_SCRAP_18');
  let body = '';
  if (scene === 0) {
    const cash = quote('USD') || data.quotes.find(q => IDS.includes(q.id));
    const orbit = ease(t/1.6);
    body = '<g transform="translate('+(-95+orbit*120)+' 0)" opacity=".28">'+[310,365,420].map(r =>
      '<circle cx="815" cy="1070" r="'+r+'" fill="none" stroke="#6aa78b" stroke-width="2"/>').join('')+'</g>';
    body += text(930,672,76,'إلى أين تحرّك السعر؟',white,700);
    body += move(-.1,box(88,820,844,390,'#174b3c',28)+box(116,826,788,5,lime,3)+text(872,933,50,LABELS[cash.id],white,700)+
      text(872,1082,146,cash.price.toFixed(2),lime,700)+text(872,1150,36,'د.ل لكل وحدة',white),-38,10);
  } else if (scene === 1) {
    body = move(0,text(930,495,83,'أسعار السوق',ink,700)+text(930,562,34,'د.ل لكل وحدة من العملة',muted));
    body += IDS.map((id,i) => {
      const q=quote(id), y=635+i*196;
      return move(.19+i*.18,box(86,y,846,169,i===0?'#e3eccd':'#fffdf3',21)+box(915,y+23,6,122,['#327859','#aa7531','#4478a8'][i],3)+
        text(875,y+101,44,LABELS[id],ink,700)+
        text(128,y+111,78,q ? q.price.toFixed(2) : '—',ink,700,'start'),-45,0);
    }).join('');
    if(goldQuote) body += move(.85,box(86,1242,846,122,ink,19)+text(875,1317,36,'ذهب كسر 18',gold,700)+
      text(120,1317,36,goldQuote.price.toFixed(2)+' د.ل للجرام',white,700,'start'));
  } else if (scene === 2) {
    const plot = { x: 110, y: 752, w: 735, h: 530 };
    const px = at => plot.x + (at-data.minAt)/(data.maxAt-data.minAt)*plot.w;
    const py = price => plot.y+plot.h-(price-data.low)/(data.high-data.low)*plot.h;
    const p=ease((t-.18)/2.25), until=data.minAt+p*(data.maxAt-data.minAt);
    let graph='<defs><clipPath id="draw"><rect x="102" y="736" width="'+(8+p*(plot.w+9))+'" height="563"/></clipPath></defs>';
    graph+=box(78,682,916,740,'#0c3b36',24);
    for(let i=0;i<=4;i++){
      const price=data.low+(data.high-data.low)*i/4,y=py(price);
      graph+=line(110,y,846,y,'#3e6257',2,'4 8')+text(960,y+10,33,price.toFixed(2),muted);
    }
    for(let i=0;i<3;i++){
      const at=data.minAt+(data.maxAt-data.minAt)*i/2;
      graph+=text(px(at),1350,26,clock(at),fg,400,'middle');
      if(tripoliDate(data.minAt)!==tripoliDate(data.maxAt)) graph+=text(px(at),1390,22,day.format(at),muted,400,'middle');
    }
    const legend=IDS.map((id,i)=>{
      const x=926-i*273;
      return line(x-22,641,x,641,COLORS[id],6)+text(x-34,649,27,LABELS[id],white,700);
    }).join('');
    for(const id of IDS){
      const points=data.series[id];
      if(!points.length) continue;
      const commands=stepTrace(points,px,py,data.maxAt);
      const current=points.filter(point=>point.at<=until).at(-1);
      graph+='<g clip-path="url(#draw)"><path d="'+commands+'" fill="none" stroke="'+COLORS[id]+'" stroke-width="8" stroke-linejoin="round"/>'+
        points.map(point=>'<circle cx="'+px(point.at)+'" cy="'+py(point.price)+'" r="3" fill="'+COLORS[id]+'"/>').join('')+'</g>';
      if(current) graph+='<circle cx="'+px(current.at)+'" cy="'+py(current.price)+'" r="14" fill="'+COLORS[id]+'" opacity="0.22"/><circle cx="'+px(current.at)+'" cy="'+py(current.price)+'" r="8" fill="'+COLORS[id]+'" stroke="'+bg+'" stroke-width="3"/>';
    }
    if(IDS.some(id=>data.series[id].length)){
      const cursor=110+p*plot.w;
      graph+=line(cursor,743,cursor,1285,'#cce884',2,'5 9')+text(cursor,716,25,clock(until),lime,700,'middle');
    } else graph+=text(812,1020,30,'لا تتوفر نقاط تاريخية موثّقة',muted);
    body=move(0,text(930,495,72,'حركة السوق',fg,700)+text(930,564,32,'آخر سعر مرصود يستمر حتى التحديث',muted)+legend+graph);
  } else if (scene === 3) {
    const pair=data.spread;
    const amount=pair?(pair.amount>0?'+':'')+pair.amount.toFixed(2):'—';
    const gapLabel=pair ? (pair.amount>0?'الصكوك أعلى من الكاش':pair.amount<0?'الصكوك أقل من الكاش':'الكاش والصكوك بنفس السعر') : 'لا تتوفر لقطة مشتركة حديثة';
    body=move(0,text(930,491,71,'فرق الكاش والصكوك',ink,700)+text(930,559,32,gapLabel,muted));
    body+=move(.22,box(86,629,846,302,ink,28)+box(114,635,790,5,lime,3)+text(869,807,150,amount,lime,700)+text(869,880,39,'د.ل لكل دولار',white),-45,8);
    if(pair) body+=move(.55,
      line(86,1005,931,1005,'#95a884')+text(927,1070,32,'دولار كاش',muted,700)+text(87,1073,51,pair.cash.toFixed(2),ink,700,'start')+
      line(86,1122,931,1122,'#95a884')+text(927,1187,32,'دولار صكوك',muted,700)+text(87,1190,51,pair.checks.toFixed(2),ink,700,'start'));
  } else {
    const scale = .82 + .18 * ease(t / .7);
    body = move(0, '<g transform="translate(540 840) scale('+scale+') translate(-540 -840)">'+
      box(335,635,410,410,'#0b3b2e',48)+
      '<svg x="355" y="655" width="370" height="370" viewBox="250 200 1500 1500"><image width="2000" height="2000" href="data:image/png;base64,'+art.logo+'"/></svg></g>')+
      move(.35,text(540,1170,67,'مؤشر الدينار',white,700,'middle')+
        text(540,1250,42,'تابعنا لأسعار السوق كل يوم',lime,700,'middle')+
        text(540,1360,33,'facebook.com/libyaindex',white,400,'middle'));
  }
  const cut = cuts.find(c=>Math.abs(seconds-c)<.20);
  const wipe = cut ? ease((seconds-cut+.20)/.20) : 0;
  const exit = cut ? ease((seconds-cut)/.20) : 0;
  const band=cut ? box(1080*exit,0,1080*(wipe-exit),1920,gold) : '';
  const dateParts = fullDate.formatToParts(data.now);
  const date = dateParts.filter(part => part.type !== 'literal').map(part => part.value).join(' / ');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">'+
    box(0,0,1080,1920,bg)+box(0,0,1080,10,dark?lime:ink)+'<g font-family="thmanyah sans">'+
    box(836,196,98,98,'#0b3d2e',18)+logo+text(801,246,43,'مؤشر الدينار',fg,700)+text(801,291,27,'نشرة السوق الليبي',muted)+
    line(87,340,932,340,dark?'#4a7060':'#a1b391')+
    text(930,390,25,data.demo?'بيانات تجريبية':'أسعار استرشادية',muted,700)+text(87,390,29,clock(data.now)+' · طرابلس',muted,400,'start')+
    text(87,246,27,weekday(data.now),muted,700,'start')+text(87,288,27,date,muted,700,'start')+
    body+line(87,1625,932,1625,dark?'#4a7060':'#a1b391')+
    text(930,1685,25,'آخر الأسعار المرصودة · سوق موازٍ',muted)+
    [0,1,2,3,4].map(i=>box(86+i*47,1668,35,6,i===phase?(dark?lime:ink):(dark?'#4a7060':'#a1b391'),3)).join('')+
    '</g>'+band+'</svg>';
}

return frameSvg;
};
