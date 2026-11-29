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
module.exports = { openingQtyMap, setOpeningQty };
