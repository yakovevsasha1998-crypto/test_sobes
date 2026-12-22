// Управление точкой и постраничный журнал. Все расчёты денег выполняет API.
function management(client, getState, commit, fail, selectShop) {
  const $ = id => document.getElementById(id);
  const {money,escape:esc}=ShopView;
  const dialog=$('manage'), form=$('settings'), options=$('options'), apply=$('apply');
  const message=(text)=>'<p class="hint">'+text+'</p>';
  const field=(label,key,value,min,max)=>
    '<label>'+label+'<input type="number" name="'+key+'" min="'+min+'" max="'+max+'" value="'+value+'" required></label>';
  const tile=(title,body)=>'<div class="tile"><b>'+title+'</b><small>'+body+'</small></div>';
  let submit, pending=false, cursor=1, revision=0;

  function modal(title,html,button,action) {
    $('manageTitle').textContent=title;
    $('problem').textContent='';
    options.innerHTML=html;
    apply.hidden=!button;
    apply.textContent=button || '';
    submit=action;
    dialog.showModal();
  }
  dialog.oncancel=e=>{ if(pending) e.preventDefault(); };
  form.onsubmit=async e=>{
    e.preventDefault();
    if (!submit || pending) return;
    const values=Object.fromEntries(new FormData(form));
    pending=true;
    dialog.inert=true;
    try {
      const result=await submit(values);
      dialog.close();
      commit(result);
    } catch (error) {
      if(error.rejected) $('problem').textContent=error.message;
      else { dialog.close(); fail(error.message+' Обновите состояние и сверьте журнал.'); }
    } finally {pending=false; dialog.inert=false;}
  };

  function growth(s) {
    if (s.level===3) {
      modal('Моя сеть',message('В каждой точке своя касса, склад, игровые дни и правило закупки. Теперь приходит 16 покупателей за день.')+
        s.shops.map(p=>tile((p.id===s.id?'':'<button type="button" data-shop="'+p.id+'">Перейти</button>')+
          esc(p.name)+(p.id===s.id?' · здесь':''),'День '+p.day+' · Касса '+money(p.cash))).join(''));
      options.querySelectorAll('[data-shop]').forEach(b=>b.onclick=()=>{
        dialog.close();
        selectShop(Number(b.dataset.shop));
      });
      return;
    }
    const first=s.level===1, enough=s.revenue>=s.goal && (first || s.cash>=2000);
    modal('Развитие бизнеса',message('Сейчас '+s.stage.toLowerCase()+' «'+esc(s.name)+'». За игровой день приходит '+s.visitors+' покупателей.')+
      tile('01  ·  Ларёк → Магазин', 'Выручка от 500 ₽. Поток растёт с 6 до 12 покупателей в день. Переход бесплатный.')+
      tile('02  ·  Магазин → Сеть','Выручка от 2 500 ₽ и 2 000 ₽ в кассе. Переведём 1 000 ₽ в новую точку. В каждой точке будет по 16 покупателей в день.')+
      message('Выручка '+money(s.revenue)+' · Касса '+money(s.cash)+
        (enough ? '. Условия выполнены.' : '. Включите автозаказ и проживите несколько дней.')),
      enough?(first?'Открыть магазин':'Открыть вторую точку за 1 000 ₽'):null,
      ()=>client.act('expand'));
  }

  function catalog(s) {
    modal('Найти товар',message('Остатки и цены в точке «'+esc(s.name)+'»')+
      '<input type="search" id="find" placeholder="Товар или поставщик" aria-label="Поиск">'+
      '<label>Только в наличии<input type="checkbox" id="inStock"></label><div id="list"></div>');
    const show=()=>{
      const q=$('find').value.trim().toLowerCase();
      $('list').innerHTML=s.products.filter(p=>(!$('inStock').checked || p.stock>0)
        && (p.name+' '+p.supplier).toLowerCase().includes(q)).map(p=>tile(
        esc(p.name)+' · '+p.stock+' шт.',esc(p.supplier)+' · '+money(p.cost)+' → '+money(p.price))).join('') || message('Совпадений нет.');
    };
    $('find').oninput=$('inStock').onchange=show;
    show();
  }

  const actions={
    growth, catalog,
    rule:s=>modal('Автозаказ',
      message('В начале каждого игрового дня и после продажи проверяем запас товара. Если он не превышает порог, заказываем одну партию.')+
      '<label>Заказывать автоматически<input name="enabled" type="checkbox" '+(s.rule.enabled?'checked':'')+'></label>'+
      field('Порог, шт.','threshold',s.rule.threshold,0,100)+field('Размер партии, шт.','batch',s.rule.batch,1,100)+
      message('Если денег не хватит на всю партию, пропустим заказ. Поставки видны в журнале по фильтру «Автозаказ».'),
      'Сохранить правило',v=>client.act('rule',{enabled:!!v.enabled,threshold:+v.threshold,batch:+v.batch})),
    days:s=>modal('Поток покупателей',message('Пройдут новые дни только в точке «'+esc(s.name)+'». В день придут '+s.visitors+' покупателей за 1–3 единицами товара каждый.')+
      tile(s.rule.enabled?'Автозаказ включён':'Автозаказ выключен',s.rule.enabled?
        'Порог '+s.rule.threshold+' шт. · Партия '+s.rule.batch+' шт.':'Сначала пополните склад или включите автозаказ. Если товара не хватит, покупатель уйдёт.')+
      field('Сколько дней прожить','days',3,1,100),
      'Запустить смены',v=>client.act('simulate',{days:+v.days})),
    payout:s=>modal('Забрать заработок',
      tile('Доступно '+money(s.available),'Уже забрано '+money(s.withdrawn)+'. В кассе сохраняем резерв 1 000 ₽.')+
      (s.available?field('Сумма, ₽','amount',Math.min(100,s.available),1,Math.min(1000000,s.available)):message('Продайте товары, чтобы превысить стартовый резерв.'))+
      message('Вывод уменьшает кассу. В закупки он не входит. Для открытия сети понадобится 2 000 ₽ в первой кассе.'),
      s.available?'Забрать деньги':null,v=>client.act('withdrawals',{amount:+v.amount})),
    weights:s=>{
      const sum=s.products.reduce((n,p)=>n+p.weight,0);
      modal('Как меняется спрос',message('Каждые 2 проданные единицы добавляют 1 к весу товара, максимум до 5. Чем больше вес, тем чаще его выбирают при симуляции.')+
        s.products.map(p=>tile(esc(p.name)+' · '+(100*p.weight/sum).toFixed(1)+'%',
          '<progress max="'+sum+'" value="'+p.weight+'"></progress>Продано с момента сброса '+p.sold+' шт. · Вес '+p.weight+' из 5')).join('')+
        message('Сброс вернёт равные шансы по 25%. Операции, деньги и склад сохранятся.'),
        'Сбросить веса',()=>client.act('learning/reset'));
    },
    log:s=>{
      const filter=$('lookup');
      filter.reset();
      filter.elements.end.value=s.day;
      filter.elements.start.max=filter.elements.end.max=s.day;
      $('ledgerTitle').textContent='Журнал · '+s.name;
      $('ledger').showModal();
      fetchPage(1);
    }
  };

  const labels={purchase:'Закупка',sale:'Продажа',withdrawal:'Вывод владельцу',
    transfer_in:'Перевод в кассу',transfer_out:'Перевод в филиал'};
  async function fetchPage(page) {
    const number=++revision;
    const params={page};
    for (const [k,v] of new FormData($('lookup'))) if(v) params[k]=v;
    $('records').textContent='Загружаем…';
    $('reconcile').textContent=$('logPage').textContent='';
    $('prevLog').disabled=$('nextLog').disabled=true;
    try {
      const data=await client.history(params);
      if(number!==revision) return;
      const s=getState();
      cursor=data.page;
      $('reconcile').textContent='Все операции за дни '+data.start+'–'+data.end+' · '+(data.balanced?'Касса сходится':'Расхождение')+
        '. Старт '+money(data.opening)+', продажи '+money(data.revenue)+', закупки '+money(data.expenses)+
        ', поток от торговли '+money(data.net)+', вывод '+money(data.withdrawn)+', переводы '+money(data.transfers)+
        '. Итог '+money(data.closing)+'. Фильтры ниже меняют только список.';
      $('records').innerHTML=data.operations.map(o=>{
        const item=s.products.find(p=>p.id===o.product_id);
        const reason=o.source==='auto'?'Автозаказ':o.source==='simulation'?'Поток покупателей':'Вручную';
        const title=labels[o.kind]+(item?' · '+esc(item.name)+' × '+o.quantity+' по '+money(o.unit_price):'');
        return '<article><div class="row"><b>'+title+'</b><strong class="'+(o.delta>0?'plus':'minus')+'">'+
          (o.delta>0?'+':'')+money(o.delta)+'</strong></div><small>№ '+o.id+' · День '+o.day+' · '+reason+
          (o.note?' · '+esc(o.note):'')+'</small><small>Касса '+money(o.cash_after-o.delta)+' → '+money(o.cash_after)+
          (item?' · Запас '+(o.stock_after+(o.kind==='sale'?1:-1)*o.quantity)+' → '+o.stock_after+' шт.':'')+'</small></article>';
      }).join('') || 'Ничего не найдено.';
      $('logPage').textContent=cursor+' / '+data.pages+' · '+data.count+' зап.';
      $('prevLog').disabled=cursor<=1;
      $('nextLog').disabled=cursor>=data.pages;
    } catch(e) { if(number===revision) $('records').textContent=e.message; }
  }
  $('lookup').onsubmit=e=>{e.preventDefault();fetchPage(1);};
  $('prevLog').onclick=()=>fetchPage(cursor-1);
  $('nextLog').onclick=()=>fetchPage(cursor+1);
  return type=>{
    if(!Object.hasOwn(actions,type)) return false;
    actions[type](getState());
    return true;
  };
}
