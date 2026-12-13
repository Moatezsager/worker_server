module.exports = function createEditorial({ xml, clock, weekday, ease, IDS, LABELS, timelines, stepTrace }) {
  const night='#12151e', paper='#fff4e6', red='#ee7254', mint='#7cd9c8';
  const colors=[mint,red,'#c1aff0'];
  const text=(x,y,fontSize,value,fill=paper,weight=400,anchor='end')=>
    '<text x="'+x+'" y="'+y+'" font-size="'+fontSize+'" fill="'+fill+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+xml(value)+'</text>';
  const path=(d,fill,stroke='none',w=1,extra='')=>
    '<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" '+extra+'/>';
  const group=(body,opacity=1,transform='')=>'<g opacity="'+opacity+'" transform="'+transform+'">'+body+'</g>';
  const format=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Tripoli',day:'2-digit',month:'2-digit',year:'numeric'});
  const day=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Tripoli',day:'2-digit',month:'2-digit'});
  const defs='<defs><radialGradient id="halo"><stop stop-color="#42374d"/><stop offset="1" stop-color="#12151e" stop-opacity="0"/></radialGradient><linearGradient id="scanlight"><stop stop-color="#7cd9c8" stop-opacity="0"/><stop offset="1" stop-color="#7cd9c8" stop-opacity=".2"/></linearGradient></defs>';
  let cachedStaticKey='', cachedHeader='';
  return function cut(data, seconds, art) {
    const [split,graphAt,pricesAt,brandAt]=timelines.briefing;
    const scene=seconds<brandAt ? (seconds<pricesAt ? (seconds<graphAt ? 0 : 1) : 2) : 3;
    const starts=[0,graphAt,pricesAt,brandAt];
    function renderScene(scene,t){
      const show=(body,delay=0,dx=0,dy=44)=>{
        const p=ease((t-delay)/.65);
        return group(body,p,'translate('+dx*(1-p)+' '+dy*(1-p)+')');
      };
      let base='';
      if(scene===0){
        const pair=data.spread;
        const quote=data.quotes.find(item=>IDS.includes(item.id));
        base+=text(994,465,72,pair ? 'كم فرق الكاش عن الصكوك؟' : LABELS[quote.id],paper,700);
        if(!pair) base+=show(text(994,788,144,quote.price.toFixed(2),mint,700)+
          text(994,880,38,'د.ل لكل وحدة','#c1baca')+text(994,1090,43,'كيف تحرّك السعر اليوم؟',paper,700),-.2);
        if(pair){
          const p=ease((t-split)/.7);
          const sign=pair.amount>0?'الصكوك أعلى من الكاش':pair.amount<0?'الصكوك أقل من الكاش':'الكاش والصكوك بنفس السعر';
          base+=path('M86 627H'+(86+908*p),'none','#796269',2)+
            show(text(994,819,147,Math.abs(pair.amount).toFixed(2),paper,700)+
              text(989,887,34,'د.ل لكل دولار',paper,700)+text(989,957,34,sign,'#e2b8aa',700),-.1,0,25);
          base+=show(path('M86 1035H994 M540 1090V1306','none','#4b4c5f',2)+
            text(948,1137,36,'دولار كاش',mint,700)+text(947,1252,72,pair.cash.toFixed(2),paper,700)+
            text(497,1137,36,'دولار صكوك',red,700)+text(496,1252,72,pair.checks.toFixed(2),paper,700),.68,0,25);
        }
      } else if(scene===1){
        base+=show(text(994,465,76,'حركة السوق',paper,700)+text(994,540,30,'د.ل لكل وحدة · مقياس مشترك','#c1baca'));
        const x0=113,y0=735,w=730,h=560;
        const px=at=>x0+w*(at-data.minAt)/(data.maxAt-data.minAt);
        const py=price=>y0+h*(data.high-price)/(data.high-data.low);
        const p=ease((t-.22)/2.25), scan=x0+w*p;
        let graph='';
        for(let i=0;i<=4;i++){
          const y=y0+h*i/4, value=data.high-(data.high-data.low)*i/4;
          graph+=path('M113 '+y+'H843','none','#4b4c5f',1.5,'stroke-dasharray="3 12"')+text(974,y+9,33,value.toFixed(2),'#c1baca');
        }
        for(let i=0;i<3;i++){
          const at=data.minAt+(data.maxAt-data.minAt)*i/2;
          graph+=text(px(at),1360,25,clock(at),'#e2d5d4',400,'middle');
          if(day.format(data.minAt)!==day.format(data.maxAt)) graph+=text(px(at),1401,22,day.format(at),'#c1baca',400,'middle');
        }
        const lines=IDS.map((id,i)=>{
          const points=data.series[id];
          const d=stepTrace(points,px,py,data.maxAt);
          const last=points.at(-1);
          return path(d,'none',colors[i],8,'stroke-linejoin="round"')+points.map(point=>'<circle cx="'+px(point.at)+'" cy="'+py(point.price)+'" r="4" fill="'+colors[i]+'"/>').join('')+
            (last ? '<circle cx="'+px(last.at)+'" cy="'+py(last.price)+'" r="11" fill="'+colors[i]+'" opacity="0.22"/>' : '');
        }).join('');
        if(IDS.some(id=>data.series[id].length)){
          graph+='<defs><clipPath id="scan"><rect x="104" y="718" width="'+(9+w*p+5*p)+'" height="606"/></clipPath></defs>'+
            '<rect x="96" y="712" width="768" height="608" rx="18" fill="#171b27"/>'+
            '<rect x="'+Math.max(113,scan-52)+'" y="735" width="'+Math.min(52,w*p)+'" height="560" fill="url(#scanlight)"/>'+
            '<g clip-path="url(#scan)">'+lines+'</g>'+path('M'+scan+' 720V1311','none',mint,2);
        }else graph+=text(495,1010,37,'لا تتوفر نقاط تاريخية موثّقة','#c1baca',400,'middle');
        graph+=IDS.map((id,i)=>path('M'+(975-i*270)+' 634h-30','none',colors[i],6)+text(929-i*270,644,29,LABELS[id],colors[i],700)).join('');
        base+=show(graph,.10,0,24);
      } else if(scene===2){
        base+=show(text(994,465,76,'أحدث الأسعار',paper,700)+text(994,540,30,'د.ل لكل وحدة من العملة','#c1baca'));
        for(const [i,id] of IDS.entries()){
          const quote=data.quotes.find(item=>item.id===id), y=724+i*214;
          base+=show(path('M86 '+(y-97)+'H994','none','#4b4c5f',2)+
            path('M989 '+(y-57)+'v91','none',colors[i],5)+
            text(956,y+18,44,LABELS[id],colors[i],700)+
            text(89,y+27,84,quote?quote.price.toFixed(2):'—',paper,700,'start'),i*.12,0,24);
        }
        const metal=data.quotes.find(item=>item.id==='GOLD_SCRAP_18');
        if(metal) base+=show(path('M86 1274H994','none','#4b4c5f',2)+text(956,1390,37,'ذهب كسر 18',red,700)+
          text(89,1390,40,metal.price.toFixed(2)+' د.ل للجرام',paper,700,'start'),.5,0,24);
      } else {
        const p=ease(t/.86), a=330+190*(1-p);
        base+='<ellipse cx="540" cy="883" rx="490" ry="440" fill="url(#halo)"/>'+
          '<circle cx="540" cy="883" r="'+a+'" fill="none" stroke="#776075" stroke-width="2" stroke-dasharray="2 16"/>'+
          '<circle cx="540" cy="883" r="'+(a-46)+'" fill="none" stroke="#e67e65" stroke-width="2"/>'+
          show('<svg x="330" y="673" width="420" height="420" viewBox="250 200 1500 1500"><image width="2000" height="2000" href="data:image/png;base64,'+art.logo+'"/></svg>'+
            text(540,1265,67,'مؤشر الدينار',paper,700,'middle')+text(540,1350,42,'تابعنا لأسعار السوق كل يوم',paper,700,'middle')+
            text(540,1420,31,'facebook.com/libyaindex',red,700,'middle'),.06,0,38);
      }
      return base;
    }
    const headerKey=data.now+'|'+(data.demo?'1':'0');
    if(headerKey!==cachedStaticKey){
      cachedStaticKey=headerKey;
      const sample=data.demo?text(88,281,24,'بيانات تجريبية','#c1baca',700,'start'):'';
      cachedHeader='<rect width="1080" height="1920" fill="'+night+'"/>'+
        '<rect width="1080" height="8" fill="'+red+'"/>'+
        path('M86 227H994','none','#414253')+
        text(994,190,36,'مؤشر الدينار',paper,700)+text(88,148,27,weekday(data.now),paper,700,'start')+text(88,190,30,format.format(data.now),red,700,'start')+
        text(994,281,27,clock(data.now)+' · توقيت طرابلس','#c1baca')+sample;
    }

    const t=seconds-starts[scene];
    const blend=scene===0?1:ease(t/.42);
    const previous=scene>0 && blend<1 ? group(renderScene(scene-1,seconds-starts[scene-1]),1-blend) : '';
    const body=previous+group(renderScene(scene,t),blend);
    const footer=path('M86 1580H994','none','#414253',2)+
      text(994,1645,26,'أسعار السوق الموازي · للاسترشاد','#c1baca')+
      [0,1,2,3].map(i=>path('M'+(88+i*41)+' 1634h30','none',i===scene?red:'#525065',4,'stroke-linecap="round"')).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920">'+defs+'<g font-family="thmanyah sans">'+cachedHeader+body+footer+'</g></svg>';
  };
};
