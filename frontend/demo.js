// Изолированная имитация сервера для проверки экрана без FastAPI.
const Demo = (() => {
  const key = 'retail-tycoon.shop.demo.1';
  const queue = [
    {name: 'Анна', product_id: 1, quantity: 2},
    {name: 'Павел', product_id: 2, quantity: 1},
    {name: 'Лена', product_id: 3, quantity: 2},
    {name: 'Марк', product_id: 4, quantity: 3}
  ];
  const copy = value => JSON.parse(JSON.stringify(value));
  function initial() {
    return {
      id: 1, name: 'У дома', day: 1, cash: 1000, revenue: 0, expenses: 0,
      products: [
        {id: 1, name: 'Вода',   cost: 30, price: 50, stock: 0},
        {id: 2, name: 'Хлеб',   cost: 40, price: 65, stock: 0},
        {id: 3, name: 'Молоко', cost: 60, price: 90, stock: 0},
        {id: 4, name: 'Яблоки', cost: 50, price: 80, stock: 0}
      ],
      customer: {...queue[0]}, operations: []
    };
  }
  function apply(state, kind, productId, qty) {
    if (!Number.isSafeInteger(qty) || qty < 1) throw Error('Введите целое число от 1.');
    if (kind !== 'purchase' && kind !== 'sale') throw Error('Неизвестный тип операции.');
    const next = copy(state);
    const item = next.products.find(item => item.id === productId);
    if (!item) throw Error('Товар не найден.');
    const buying = kind === 'purchase';
    const delta = (buying ? -item.cost : item.price) * qty;
    if (!Number.isSafeInteger(delta)) throw Error('Слишком большое количество.');
    if (buying && -delta > next.cash) throw Error('Не хватает денег. Уменьшите партию.');
    if (!buying && item.stock < qty) throw Error('На складе ' + item.stock + ' шт., нужно ' + qty + '.');
    item.stock += buying ? qty : -qty;
    next.cash += delta;
    if (buying) next.expenses -= delta;
    else next.revenue += delta;
    const c = next.customer;
    if (!buying && c && c.product_id === productId && c.quantity === qty) {
      next.customer = {...queue[(queue.findIndex(q => q.name === c.name) + 1) % queue.length]};
    }
    next.operations.unshift({
      id: next.operations.length + 1, day: next.day, kind,
      product_id: productId, quantity: qty, delta, cash_after: next.cash, stock_after: item.stock
    });
    return next;
  }
  // Если браузер запретил хранилище для file://, игра остаётся доступной до закрытия страницы.
  function open() {
    let store, current = initial();
    try {
      store = window.localStorage;
      const saved = store.getItem(key);
      if (saved) current = JSON.parse(saved);
      store.setItem(key, JSON.stringify(current));
    } catch { store = null; }
    function save(value) {
      current = value;
      try { store?.setItem(key, JSON.stringify(current)); } catch { store = null; }
      return copy(current);
    }
    return {
      get persistent() { return Boolean(store); },
      read: () => copy(current),
      trade: (kind, id, quantity) => save(apply(current, kind, id, quantity)),
      reset: () => save(initial())
    };
  }
  return {initial, apply, open};
})();
if (typeof module !== 'undefined') module.exports = Demo;
