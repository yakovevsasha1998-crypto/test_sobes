(() => {
  const $ = id => document.getElementById(id);
  const {money, escape: esc, render} = ShopView;
  const demo = new URLSearchParams(location.search).get('mode') !== 'api';
  const client = demo ? Demo.open() : connectShop();
  if (!demo) client.select(Number(sessionStorage.getItem('retail-point')) || 1);
  const narrow = matchMedia('(max-width: 899px)');
  let state, selection, timer, busy = false, page = 0;
  const product = id => state.products.find(p => p.id === id);
  const rub = n => money(n).replaceAll('\u00a0',' ');

  const manage = !demo && management(client,()=>state, result=>{
    state=result;
    draw();
    notify('Сохранено · '+state.name+' · День '+state.day);
  },fault,id=>{
    sessionStorage.setItem('retail-point',String(id));
    client.select(id);
    load();
  });
  function draw() {
    if (!state) return;
    $('screen').innerHTML = render(state, narrow.matches, demo);
    $('note').textContent = demo
      ? (client.persistent ? 'Демо сохраняется в этом браузере.' : 'Хранилище недоступно. Демо работает до перезагрузки.')
      : statusLine(state);
    document.title='Retail Tycoon · '+state.name+' · День '+state.day;
  }
  function statusLine(s) {
    const r=s.report;
    const info=s.balanced?'Касса и склад сходятся.':'Есть расхождение с журналом.';
    return info+' '+(r.sales||r.orders||r.missed||r.refused ?
      'Продажи: '+r.sales+' · Автозаказы: '+r.orders+' · Ушли без товара: '+r.missed+
      ' · Пропущено поставок из-за нехватки денег: '+r.refused :
      'Включите автозаказ и нажмите «Прожить дни», чтобы запустить поток покупателей.');
  }
  function notify(message) {
    clearTimeout(timer);
    $('toast').textContent = message;
    timer = setTimeout(() => { $('toast').textContent = ''; }, 3500);
  }
  function lock(value) {
    busy = value;
    $('screen').inert = value || !$('fault').hidden;
    $('retry').disabled = value;
    for (const control of $('tradeForm').elements) control.disabled = value;
  }
  function fault(message) {
    $('fault').hidden = false;
    $('fault').querySelector('span').textContent = message;
    if (!state) $('screen').textContent = '';
    $('fault').scrollIntoView({block:'nearest'});
  }
  async function load() {
    if (busy) return;
    lock(true);
    try {
      state = await client.read();
      $('fault').hidden = true;
      draw();
    } catch (e) {
      if (!demo && e.rejected) {
        client.select(1);
        sessionStorage.removeItem('retail-point');
      }
      fault(e.message);
    }
    finally { lock(false); }
  }
  function summary() {
    const {item,kind} = selection, buying = kind === 'purchase';
    const n = $('quantity').valueAsNumber;
    const valid = Number.isSafeInteger(n) && n > 0;
    const delta = valid ? n * (buying ? -item.cost : item.price) : 0;
    const stock = item.stock + (valid ? (buying ? n : -n) : 0);
    const cash = state.cash + delta;
    let message = '';
    if (!valid || !Number.isSafeInteger(delta)) message = 'Укажите целое количество от 1.';
    else if (cash < 0) message = 'В кассе не хватает ' + rub(-cash) + '. Уменьшите партию.';
    else if (stock < 0) message = 'На складе только ' + item.stock + ' шт. Сначала закупите товар.';
    $('issue').textContent = message;
    const row=(key,value)=>`<div class="row"><span>${key}</span><b>${value}</b></div>`;
    $('totals').innerHTML = message
      ? row('В кассе',rub(state.cash)) + row('На складе',item.stock+' шт.')
      : row('Касса после операции',rub(cash)) + row('Остаток',stock+' шт.');
    $('submit').disabled = Boolean(message) || busy;
    $('submit').textContent = (buying ? 'Закупить' : 'Продать') + (message ? '' : ' за '+rub(Math.abs(delta)));
  }
  function openTrade(action,id) {
    const item = product(id);
    const buying = ['supply','purchase'].includes(action);
    const available = Math.floor(state.cash/item.cost);
    const requested = action === 'serve' ? state.customer.quantity : 1;
    const defaultQty = buying ? Math.max(1,Math.min(10,available)) : requested;
    selection = {item,kind: buying ? 'purchase' : 'sale'};
    $('caption').textContent = (buying ? 'Закупка' : 'Продажа')+' · '+item.name;
    $('terms').textContent = rub(buying ? item.cost : item.price) + ' за шт.  •  ' +
      (buying ? 'Можно купить до '+available : 'На складе '+item.stock) + ' шт.';
    if (buying && item.supplier) $('terms').textContent+=' · Поставщик «'+item.supplier+'»';
    $('quantity').value = defaultQty;
    summary();
    $('trade').showModal();
    $('quantity').select();
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || $('submit').disabled) return;
    const {item,kind}=selection;
    const n=$('quantity').valueAsNumber;
    lock(true);
    try {
      state = await client.trade(kind,item.id,n);
      $('trade').close();
      draw();
      notify((kind === 'sale' ? 'Продано' : 'Получено')+' · '+item.name+' × '+n+' · В кассе '+rub(state.cash));
    } catch (e) {
      // При потере связи результат записи неизвестен. Повторить можно только чтение.
      if (e.rejected || demo) $('issue').textContent=e.message;
      else {
        $('trade').close();
        fault(e.message+' Сверьте журнал перед повторной операцией.');
      }
    } finally { lock(false); }
  }
  function log() {
    const query=$('search').value.trim().toLowerCase(), filter=$('kind').value;
    const names=new Map(state.products.map(p => [p.id,p.name]));
    const all=state.operations, total = all.reduce((n,op) => n + op.delta,0);
    const rows=all.filter(o => (!filter || o.kind===filter)
      && names.get(o.product_id).toLowerCase().includes(query));
    const pageCount=Math.max(1,Math.ceil(rows.length/6));
    page=Math.max(0, Math.min(page,pageCount-1));
    const diff=state.cash - (1000+total);
    $('audit').textContent='Старт 1 000 ₽. Изменение по журналу '+rub(total)+'. Касса '+rub(state.cash)+'. '+
      (diff === 0 && state.revenue-state.expenses===total ? 'Итоги сходятся.' : 'Проверьте расхождение в итогах.');
    $('rows').innerHTML=rows.slice(page*6,page*6+6).map(o=>{
      const sale=o.kind==='sale';
      return `<article><b>${sale?'Продажа':'Закупка'} · ${esc(names.get(o.product_id))} × ${o.quantity}</b>
        <strong class="${sale?'plus':'minus'}">${o.delta>0?'+':''}${rub(o.delta)}</strong>
        <small>№ ${o.id} · День ${o.day} · Остаток ${o.stock_after} шт. · Касса ${rub(o.cash_after)}</small></article>`;
    }).join('') || (all.length?'Нет операций по этому фильтру.':'Здесь появится первая закупка.');
    $('page').textContent=(page+1)+' / '+pageCount;
    $('older').disabled=page===0;
    $('next').disabled=page>=pageCount-1;
  }
  function action(event) {
    const button=event.target.closest('[data-action]');
    if (!button || busy || !state) return;
    const type=button.dataset.action;
    if (manage && manage(type)) return;
    if (type==='log') {
      $('search').value=$('kind').value='';
      page=0;
      log();
      $('history').showModal();
    } else if (type==='reset' && demo) $('restart').showModal();
    else if (type==='reload') load();
    else openTrade(type,Number(button.dataset.id));
  }
  $('screen').addEventListener('click',action);
  $('screen').addEventListener('keydown',e=>{
    if ((e.key==='Enter'||e.key===' ') && !e.repeat) { e.preventDefault(); action(e); }
  });
  document.querySelectorAll('.close').forEach(button=>{
    button.addEventListener('click',()=>button.closest('dialog').close());
  });
  $('trade').oncancel=e=>{ if(busy) e.preventDefault(); };
  $('quantity').oninput=summary;
  $('minus').onclick=()=>{ $('quantity').stepDown(); summary(); };
  $('plus').onclick=()=>{ $('quantity').stepUp(); summary(); };
  $('tradeForm').onsubmit=submit;
  $('search').oninput=$('kind').onchange=()=>{ page=0; log(); };
  $('older').onclick=()=>{ page--; log(); };
  $('next').onclick=()=>{ page++; log(); };
  $('resetDemo').onclick=()=>{
    if (!demo) return;
    state=client.reset();
    $('restart').close();
    draw();
    notify('Демо начато заново');
  };
  $('retry').onclick=load;
  narrow.addEventListener('change',draw);
  load();
})();
