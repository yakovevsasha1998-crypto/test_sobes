// Из корня репозитория запустить node --test tests/frontend.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const Demo = require('../frontend/demo.js');
const View = require('../frontend/view.js');
const {connectShop,validShop} = require('../frontend/api.js');
const buy = (s,qty) => Demo.apply(s,'purchase',1,qty);
const sell = (s,qty) => Demo.apply(s,'sale',1,qty);

test('Десять бутылок на склад и две покупателю', () => {
  const opening=Demo.initial();
  const ready=buy(opening,10);
  const end=sell(ready,2);
  assert.equal(opening.cash,1000);
  assert.equal(ready.cash,700);
  assert.equal(end.cash,800);
  assert.equal(end.products[0].stock,8);
  assert.equal(end.revenue,100);
  assert.equal(end.expenses,300);
  assert.equal(end.customer.name,'Павел');
  assert.deepEqual(end.operations.map(o=>[o.kind,o.delta,o.stock_after,o.cash_after]),
    [['sale',100,8,800],['purchase',-300,10,700]]);
  assert.ok(validShop(end));
});

test('Отказ в продаже или закупке не меняет деньги и склад', () => {
  const s=buy(Demo.initial(),1);
  const before=JSON.stringify(s);
  assert.throws(()=>sell(s,2),/складе/);
  assert.throws(()=>buy(s,33),/денег/);
  assert.equal(JSON.stringify(s),before);
  assert.equal(sell(s,1).products[0].stock,0);
});

test('Отклоняются неверный товар и нецелое или неположительное количество', () => {
  for (const n of [0,-5,2.4,NaN,Infinity,'10',null]) {
    assert.throws(()=>buy(Demo.initial(),n));
  }
  assert.throws(()=>Demo.apply(Demo.initial(),'sale',999,1));
});

test('Журнал сходится после серии операций',()=>{
  let s=Demo.initial();
  for(let i=0;i<80;i++) s=sell(buy(s,5),5);
  assert.equal(s.operations.length,160);
  assert.equal(s.cash,1000+s.revenue-s.expenses);
  assert.equal(s.cash,1000+s.operations.reduce((a,x)=>a+x.delta,0));
  assert.equal(s.products[0].stock,0);
});

test('Обе раскладки показывают действия по текущим остаткам и экранируют названия',()=>{
  for (const mobile of [false,true]) {
    const s=Demo.initial();
    s.customer.name='<img>';
    const html=View.render(s,mobile,true);
    assert.ok(html.includes('data-action="supply"'));
    assert.ok(!html.includes('<img>'));
    assert.match(html,/&lt;img&gt;/);
    assert.equal((html.match(/data-action="purchase"/g)||[]).length,4);
    const ready=View.render(buy(s,2),mobile,false);
    assert.match(ready,/data-action="serve"/);
    assert.doesNotMatch(ready,/data-action="reset"/);
  }
});

test('Клиент отправляет только идентификатор и количество',async()=>{
  const trail=[];
  const api=connectShop(async (url,opt)=>{
    trail.push([opt.method||'GET',url,opt.body&&JSON.parse(opt.body)]);
    return {ok:true,json:async()=>Demo.initial()};
  });
  await api.read();
  await api.trade('purchase',1,10);
  await api.trade('sale',1,2);
  assert.deepEqual(trail,[
    ['GET','/api/shops/1',undefined],
    ['POST','/api/shops/1/purchases',{product_id:1,quantity:10}],
    ['POST','/api/shops/1/sales',{product_id:1,quantity:2}]
  ]);
});

test('Отказ API с причиной и потеря связи обрабатываются отдельно',async()=>{
  const conflict=connectShop(async()=>({ok:false,status:409,json:async()=>({detail:'Товар закончился'})}));
  await assert.rejects(conflict.trade('sale',1,1),e=>e.rejected&&e.message==='Товар закончился');
  let calls=0;
  const lost=connectShop(async()=>{calls++; throw Error('offline');});
  await assert.rejects(lost.trade('sale',1,1),/Нет ответа/);
  assert.equal(calls,1);
});

test('Повреждённые данные не переходят в интерфейс',async()=>{
  const s=Demo.initial();
  s.products[0].stock=-1;
  assert.equal(validShop(s),false);
  const api=connectShop(async()=>({ok:true,json:async()=>({cash:0})}));
  await assert.rejects(api.read(),/формат/);
});

test('Сохранение восстанавливается после повторного открытия демо',()=>{
  const values=new Map();
  global.window={localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}};
  try {
    const first=Demo.open();
    first.trade('purchase',1,10);
    const second=Demo.open();
    assert.equal(second.read().cash,700);
    second.reset();
    assert.deepEqual(Demo.open().read(),Demo.initial());
  } finally { delete global.window; }
});

test('Страница связывает кнопки, форму, журнал, фильтр и сброс',async()=>{
  // Минимальная подстановка DOM. Проверяем обработчики без сетевого доступа и браузера.
  const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
  const read=file=>fs.readFileSync(path.join(__dirname,'../frontend',file),'utf8');
  function control(){
    return {
      value:'', get valueAsNumber(){return Number(this.value);}, elements:[],
      addEventListener(name,fn){this[name]=fn;}, select(){},
      showModal(){this.open=true;}, close(){this.open=false;}
    };
  }
  const dom=Object.fromEntries([...read('index.html').matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],control()]));
  dom.fault.hidden=true;
  const context=vm.createContext({
    document:{getElementById:id=>dom[id],querySelectorAll:()=>[]},
    window:{},location:{search:''},URLSearchParams,matchMedia:()=>({matches:false,addEventListener(){}}),
    setTimeout(){},clearTimeout(){}
  });
  const click=(action,id=1)=>dom.screen.click({target:{closest:()=>({dataset:{action,id}})}});
  for(const name of ['demo.js','api.js','view.js','app.js']) vm.runInContext(read(name),context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(dom.screen.innerHTML,/Заказать партию/);
  click('supply');
  assert.equal(dom.quantity.value,10);
  await dom.tradeForm.onsubmit({preventDefault(){}});
  assert.match(dom.screen.innerHTML,/Продать за 100 ₽/);
  click('serve');
  assert.equal(dom.quantity.value,2);
  await dom.tradeForm.onsubmit({preventDefault(){}});
  click('log');
  assert.match(dom.audit.textContent,/Касса 800 ₽. Итоги сходятся/);
  dom.kind.value='sale';
  dom.kind.onchange();
  assert.match(dom.rows.innerHTML,/Продажа/);
  assert.doesNotMatch(dom.rows.innerHTML,/Закупка/);
  dom.search.value='Яблоки';
  dom.search.oninput();
  assert.match(dom.rows.innerHTML,/Нет операций/);
  dom.history.close();
  click('reset');
  dom.resetDemo.onclick();
  assert.match(dom.screen.innerHTML,/Заказать партию/);
});

test('Сеть открывает новые действия и корректно показывает переводы без товара',()=>{
  const data = Demo.initial();
  Object.assign(data,{level:3,stage:'Сеть',withdrawn:50,rule:{enabled:true},
    shops:[{cash:1400},{cash:1000}],operations:[{
      kind:'transfer_out',id:10,product_id:null,quantity:0,day:1,delta:-1000,
      stock_after:null,cash_after:1400
    }]});
  assert.ok(validShop(data));
  for (const mobile of [false,true]) {
    const svg=View.render(data,mobile,false);
    assert.match(svg,/network.svg/);
    for(const action of ['growth','days','rule','weights','payout','catalog']){
      assert.ok(svg.includes('data-action="'+action+'"'));
    }
  }
});

test('После смены точки и журнал, и покупки используют новый идентификатор',async()=>{
  const urls=[];
  const api=connectShop(async url=>{
    urls.push(url);
    return {ok:true,json:async()=>Demo.initial()};
  });
  api.select(2);
  await api.read();
  await api.act('simulate',{days:3});
  await api.history({page:2,kind:'sale'});
  await api.trade('purchase',1,5);
  assert.deepEqual(urls, ['/api/shops/2','/api/shops/2/simulate',
    '/api/shops/2/ledger?page=2&kind=sale','/api/shops/2/purchases']);
});
