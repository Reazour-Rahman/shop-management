// Opening stock of a product = current stock minus every recorded stock movement (purchases, sales, returns...).
// So correcting a wrong opening quantity changes the current stock by the same amount.
const r4 = n => Math.round(n * 10000) / 10000;

// Map of productId -> opening quantity, for all products (one query for the movements)
async function openingQtyMap(Product, StockMove, products) {
  const sums = await StockMove.aggregate([{ $match: { type: { $ne: 'opening' } } }, { $group: { _id: '$product', q: { $sum: '$qty' } } }]);
  const moved = new Map(sums.map(x => [String(x._id), x.q]));
  const out = new Map();
  for (const p of products) out.set(String(p._id), r4((p.stock || 0) - (moved.get(String(p._id)) || 0)));
  return out;
}

// Change the opening quantity of one product. Returns the updated product.
async function setOpeningQty(Product, StockMove, p, wanted) {
  const want = Number(wanted);
  if (!Number.isFinite(want) || want < 0) throw new Error('Opening stock must be 0 or more');
  const map = await openingQtyMap(Product, StockMove, [p]);
  const cur = map.get(String(p._id));
  const delta = r4(want - cur);
  if (delta === 0) return p;
  const stock = r4((p.stock || 0) + delta);
  if (stock < 0) throw new Error(`Opening stock cannot be lower than ${r4(cur - (p.stock || 0))}, because that much has already been sold or used (current stock is ${r4(p.stock || 0)}).`);
  const mv = await StockMove.findOne({ product: p._id, type: 'opening' });
  if (mv) { mv.qty = want; mv.cost = p.openingCost || 0; await mv.save(); }
  else if (want > 0) await StockMove.create({ product: p._id, type: 'opening', qty: want, cost: p.openingCost || 0, ref: 'Opening stock' });
  p.stock = stock;
  await p.save();
  return p;
}
// After the opening quantity or opening cost is corrected, the average cost has to follow.
// Average cost = (opening qty x opening cost + everything bought) / (opening qty + qty bought), the same basis the Income Statement uses for stock value.
async function refreshAvgCost(Product, StockMove, Purchase, p) {
  const openQty = Math.max((await openingQtyMap(Product, StockMove, [p])).get(String(p._id)), 0);
  const oc = p.openingCost || 0;
  let qty = openQty, val = openQty * oc;
  const purs = await Purchase.find({ 'items.product': p._id });
  for (const pu of purs) for (const l of pu.items) if (String(l.product) === String(p._id)) { qty += l.qty; val += l.total; }
  const avg = qty > 0 ? r4(val / qty) : oc;
  await Product.updateOne({ _id: p._id }, { $set: { avgCost: avg } });
  await StockMove.updateMany({ product: p._id, type: 'opening' }, { $set: { cost: oc } });
  return avg;
}
module.exports = { openingQtyMap, setOpeningQty, refreshAvgCost };
