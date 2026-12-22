// Контракт зафиксирован в docs/frontend-contract.md.
function connectShop(request = fetch) {
  let shopId=1;
  async function send(path, payload, ledger=false) {
    const options = payload ? {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    } : {cache: 'no-store'};
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      let response;
      try {
        response = await request('/api/shops/' + shopId + path, {...options, signal: controller.signal});
      } catch {
        throw Error('Нет ответа от API. Обновите состояние магазина.');
      }
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        const error = Error(typeof result?.detail === 'string' ? result.detail :
          response.status === 422 ? 'Проверьте товар и количество.' : 'Ошибка API, код ' + response.status);
        error.rejected = [400, 404, 409, 422].includes(response.status);
        throw error;
      }
      if (ledger && Array.isArray(result?.operations)) return result;
      if (!validShop(result)) throw Error('Проверьте формат ответа по docs/frontend-contract.md.');
      return result;
    } finally { clearTimeout(timeout); }
  }
  return {
    read: () => send(''),
    select: id => { shopId=id; },
    act: (path,body={}) => send('/'+path,body),
    history: params => send('/ledger?'+new URLSearchParams(params),null,true),
    trade: (kind, product_id, quantity) => {
      if (!['sale', 'purchase'].includes(kind)) throw Error('Неизвестная операция.');
      return send(kind === 'sale' ? '/sales' : '/purchases', {product_id, quantity});
    }
  };
}
function validShop(s) {
  const num = n => Number.isSafeInteger(n) && n >= 0;
  if (!s || typeof s.name !== 'string' || ![s.cash,s.day,s.revenue,s.expenses].every(num)) return false;
  if (!Array.isArray(s.products) || !Array.isArray(s.operations)) return false;
  const ids = new Set(s.products.map(p => p?.id));
  return ids.size === s.products.length && s.products.every(p =>
    p && typeof p.name === 'string' && [p.id,p.cost,p.price,p.stock].every(num) && p.id && p.cost && p.price
  ) && s.operations.every(o => o && (
      (ids.has(o.product_id) && ['purchase','sale'].includes(o.kind) && num(o.stock_after)) ||
      (o.product_id===null && ['withdrawal','transfer_in','transfer_out'].includes(o.kind))
    )
    && Number.isSafeInteger(o.delta) && [o.id,o.day,o.quantity,o.cash_after].every(num))
    && (s.customer === null || (s.customer && typeof s.customer.name === 'string'
      && ids.has(s.customer.product_id) && num(s.customer.quantity) && s.customer.quantity > 0));
}
if (typeof module !== 'undefined') module.exports = {connectShop,validShop};
