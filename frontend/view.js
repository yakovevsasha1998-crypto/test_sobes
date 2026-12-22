// Экран рисуется из снимка точки. В узком окне карточки перестраиваются в один столбец.
const ShopView = (() => {
  const ink = '#163d40', muted = '#506c70', line = '#d9e3db';
  const green = '#087763', cream = '#f6f7ee', orange = '#ef6539', white = '#ffffff';
  const fmt = new Intl.NumberFormat('ru-RU');
  const money = n => fmt.format(n) + ' ₽';
  const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;');
  const short = (s,n) => s.length > n ? s.slice(0,n - 1) + '…' : s;
  const box = (x,y,w,h,fill=white,r=14,stroke='none') =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
  const text = (x,y,label,size=16,color=ink,weight=500,anchor='start') =>
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${escape(label)}</text>`;
  const group = (x,y,inside) => `<g transform="translate(${x} ${y})">${inside}</g>`;
  function button(x,y,w,h,label,action,id=0,style='green',size=15,title=label) {
    const [bg,fg,border] = {
      green:[green,white,green], pale:['#e4f4ec',green,'#c6e8d9'],
      plain:[white,ink,'#c9d9d3'], bright:['#ffce65',ink,'#f8bc49']
    }[style];
    return `<g role="button" tabindex="0" aria-label="${escape(title)}" data-action="${action}" data-id="${id}">
      <title>${escape(title)}</title>${box(x,y,w,h,bg,9,border)}
      ${text(x+w/2,y+h/2+size*.35,label,size,fg,700,'middle')}</g>`;
  }
  // Небольшие пиктограммы в стиле вывески и иллюстрации.
  const sprites = {
    logo:['.rrrrrrrrrr.','.rwwrrwwrrw.','rrwwrrwwrrww','rrwwrrwwrrww','dpppddddpppd','.dyyydwpppd.','.dyyydwpppd.','.dddddwpppd.','.dgggdwpppd.','.dddddddddd.'],
    water:['...bbb...','...www...','..ccccc..','.cwwwbbc.','.cwccbbc.','.cbbbbbc.','.bwwwwwb.','.bbbbbbb.','.cwccbbc.','.cwbabbc.','..bbbbb..'],
    bread:['.........','...oooo..','..oywwyo.','.oyywwyo.','.oyyyyyo.','.owwyyyo.','.oywwyyo.','.oyyyyyo.','.orrryyo.','..ooooo..','.........'],
    milk:['..bbbb...','..cccc...','.bwwwwb..','bwwwwwwb.','bwwwwwab.','bwwwwwab.','bcbbbbab.','bcbbcwab.','bwwwwwab.','bwwwwwab.','bbbbbbbb.'],
    apple:['.....ggg.','...dggg..','....d....','.rrr.rrr.','rwwrrrrrx','rwrrrrrrx','rrrrrrrrx','rrrrrrrxx','.rrrrrxx.','..xx.xx..','.........'],
    coin:['..oooo..','.oyyyyo.','oywyyyyo','oyyoyyyo','oyyoyyyo','oyyyyyyo','.oyyyyo.','..oooo..'],
    crate:['..oooo..','.oyyyyo.','oyyyyyyo','ooddddyo','oyyoyyyo','oyyoyyyo','oyyoyyyo','oooooooo'],
    face:['...dddddd...','..doooorod..','.dooooorrod.','.dooodddood.','.doodpppdod.','.dppdppdppd.','.dppppppppd.','.ddppxxppdd.','..ddppppdd..','..gbbppbbg..','.ggbbggbbgg.','.gggggggggg.']
  };
  const colors = {w:'#fffdf0',r:'#f06a40',y:'#ffda7c',b:'#337eae',c:'#8bdde7',
    a:'#d7ecf2',g:'#239d75',p:'#ffcc90',o:'#bb7328',x:'#ab412c',d:ink};
  function sprite(key,x,y,unit) {
    const rows = sprites[key] || sprites.crate;
    return group(x,y,rows.map((row,j)=> [...row].map((s,i)=>
      colors[s] ? box(i*unit,j*unit,unit,unit,colors[s],0) : '').join('')).join(''));
  }
  const productIcon = id => ['crate','water','bread','milk','apple'][id] || 'crate';
  function header(s,small,demo) {
    const x = small ? 12 : 20;
    return sprite('logo',x,small?21:23,small?3:4)
      + text(x+(small?43:60),small?44:52,'Retail Tycoon',small?19:27,ink,800)
      + (small?'':text(280,50,(s.stage||'Ларёк')+' «'+short(s.name,18)+'»',17,muted,600))
      + box(small?198:698,small?20:26,small?65:86,30,demo?'#ffebc1':'#d9f4e8',15)
      + text(small?230:741,small?40:46,demo?'ДЕМО':'ИГРА',13,demo?'#81400f':green,700,'middle')
      + text(small?368:879,small?42:48,'День '+s.day,small?16:17,ink,700,'end')
      + button(small?12:900,small?64:21,small?178:118,40,'Журнал','log',0,'plain')
      + button(small?199:1030,small?64:21,small?169:110,40,demo?'Сначала':'Обновить',demo?'reset':'reload',0,'plain');
  }
  function metrics(s,small) {
    const units = s.products.reduce((n,item)=>n+item.stock,0);
    const entries = [
      ['В кассе',money(s.cash)],['Выручка',money(s.revenue)],
      ['Закупки',money(s.expenses)],['На складе',fmt.format(units)+' шт.']
    ];
    return entries.map(([label,value],i)=>{
      const x = small ? 12+i%2*182 : 20+i*284;
      const y = small ? 117+Math.floor(i/2)*87 : 82;
      const w = small ? 174:268, h = small ? 79:94, pad=small?14:20;
      const color = [white,green,'#bc4e28',ink][i];
      return group(x,y,box(0,0,w,h,i?white:ink,15,i?line:ink)
        + text(pad,small?26:31,label,small?14:16,i?muted:'#bde4da',600)
        + text(pad,small?60:72,value,Math.min(small?24:32,(w-2*pad)/value.length*1.5),color,700)
        + (small || value.length>9 ? '' : i===0 ? sprite('coin',216,35,3) : i===3 ? sprite('crate',216,35,3) :
          text(226,58,i===1?'↗':'↘',29,color,700,'middle')));
    }).join('');
  }
  function order(s,small) {
    const c=s.customer, p=c && s.products.find(item=>item.id===c.product_id);
    const w=small?356:360, h=small?205:248, pad=small?17:22;
    const frame=box(0,0,w,h,'#fff8e7',16,'#ebdfbf');
    if (!p) return frame+text(pad,41,'У прилавка тихо',22,ink,700)
      +text(pad,83,'Пока можно пополнить склад.',16,muted)
      +button(pad,h-65,w-2*pad,46,'Проверить заказы','reload');
    const enough=p.stock >= c.quantity, total=money(p.price*c.quantity);
    return frame + box(pad,small?12:20,48,48,'#ffe6b4',12)
      + sprite('face',pad+6,small?18:26,3)
      + text(pad+62,small?30:37,'ПОКУПАТЕЛЬ',12,muted,700)
      + text(pad+62,small?53:61,short(c.name,17),21,ink,700)
      + box(pad,small?69:86,w-2*pad,1,'#e6dabe',0)
      + text(pad,small?98:120,short(p.name,13)+' × '+c.quantity,20,ink,700)
      + text(w-pad,small?98:120,total,20,ink,700,'end')
      + text(pad,small?125:151,enough?'Заказ можно выдать':'Не хватает '+(c.quantity-p.stock)+' шт. на складе',15,enough?green:'#a44922',600)
      + button(pad,h-(small?63:74),w-2*pad,48,enough?'Продать за '+total:'Заказать партию',enough?'serve':'supply',p.id,enough?'green':'bright',17);
  }
  function inventory(s,small) {
    const w=small?356:1120, row=small?126:68, start=small?54:91;
    let body=box(0,0,w,start+row*s.products.length+9,white,16,line)
      + text(small?16:24,35,'Товары',22,ink,700)
      + text(w-20,34,'Цены за 1 шт.',14,muted,500,'end');
    if(!small) {
      body+=box(1,52,w-2,39,'#edf3ed',0);
      ['Товар','Закупка','Продажа','Остаток','Действия'].forEach((label,i)=>{
        body+=text([24,313,468,638,830][i],77,label,14,muted,700);
      });
    }
    s.products.forEach((p,i)=>{
      const qty=fmt.format(p.stock)+' шт.', y=start+i*row;
      const icon=box(small?16:24,12,44,44,'#eff5ee',10)+sprite(productIcon(p.id),small?24:32,17,3);
      let item=box(small?16:24,0,w-(small?32:48),1,line,0)+icon
        +text(small?73:84,small?29:(p.supplier?29:40),short(p.name,small?15:21),17,ink,700);
      if(p.supplier && !small) item+=text(84,50,p.supplier,13,muted);
      if(small) {
        item+=text(73,51,money(p.cost)+' → '+money(p.price),15,muted)
          +text(w-17,35,qty,15,p.stock?green:muted,700,'end');
      } else {
        item+=text(313,40,money(p.cost),17)+text(468,40,money(p.price),17)
          +box(638,17,124,34,p.stock?'#e7f6ec':'#f1f3f1',16)
          +text(700,39,qty,15,p.stock?green:muted,700,'middle');
      }
      item+=button(small?16:830,small?68:13,small?156:129,42,'Закупить','purchase',p.id,'pale',15,'Закупить товар «'+p.name+'»')
        +button(small?182:969,small?68:13,small?158:129,42,'Продать','sale',p.id,'plain',15,'Продать товар «'+p.name+'»');
      body+=group(0,y,item);
    });
    if(!s.products.length) body+=text(25,51,'Каталог пуст',14,muted);
    return body;
  }
  function controls(s, small) {
    const w=small?356:1120;
    const goal=s.goal, network=s.level===3;
    const pct=goal ? Math.min(1,s.revenue/goal) : 1;
    const total=s.shops.reduce((a,b)=>a+b.cash,0);
    const label=network ? 'Две точки · '+money(total) : (s.level===1?'До магазина':'До сети')+' · '+Math.round(pct*100)+'%';
    const caption=network ? 'Сумма в кассах сети' : 'Выручка '+money(s.revenue)+' из '+money(goal);
    const a=small?16:22, y=small?16:20, width=small?324:286;
    let ui=box(0,0,w,small?235:136,ink,16)
      +text(a,y+14,label,small?17:19,white,700)
      +text(a,y+37,caption,14,'#bde4da')
      +box(a,y+49,width,7,'#386064',4)
      +box(a,y+49,width*pct,7,'#ffce65',4)
      +text(a,small?97:111,'Забрано владельцем · '+money(s.withdrawn),14,'#ffdf95',600);
    const choices=[
      [network?'Мои точки':pct===1?'Расширить':'Развитие','growth','bright'],
      ['Прожить дни','days','green'],
      [s.rule.enabled?'Автозаказ · вкл':'Автозаказ','rule','plain'],
      ['Спрос','weights','plain'],
      ['Забрать ₽','payout','plain'],
      ['Поиск товара','catalog','plain']
    ];
    choices.forEach(([label,action,style],i)=>{
      const x=small?16+i%2*167:344+i%3*254;
      const top=small?108+Math.floor(i/2)*40:19+Math.floor(i/3)*54;
      ui+=button(x,top,small?157:242,small?34:44,label,action,0,style,small?14:16);
    });
    return ui;
  }
  function render(s,small=false,demo=true,scene='kiosk.svg') {
    const live=!demo && Boolean(s.rule);
    if(live) scene=['','kiosk.svg','market.svg','network.svg'][s.level];
    const w=small?380:1160, panel=small?640:460;
    const shelf=panel+(live?(small?247:155):0);
    const h=shelf+(small?54:91)+s.products.length*(small?126:68)+29;
    const x=small?12:20, y=small?292:192, sw=small?356:744, sh=sw/3;
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
      width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial, Liberation Sans, sans-serif"
      role="group" aria-label="${escape(s.stage||'Ларёк')} «${escape(s.name)}». День ${s.day}">
      <defs><clipPath id="window"><rect width="${sw}" height="${sh}" rx="16"/></clipPath></defs>
      ${box(0,0,w,h,cream,0)}${header(s,small,demo)}${metrics(s,small)}
      <g transform="translate(${x} ${y})" clip-path="url(#window)">
        <image width="${sw}" height="${sh}" xlink:href="${scene}"/>
      </g>
      ${group(small?12:780,small?423:192,order(s,small))}
      ${live?group(x,panel,controls(s,small)):''}
      ${group(x,shelf,inventory(s,small))}
    </svg>`;
  }
  return {render, money, escape};
})();
if (typeof module !== 'undefined') module.exports = ShopView;
