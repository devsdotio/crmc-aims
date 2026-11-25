/** Remaining lot qty after a delivered-line quantity correction. */
export function computeDeliveredLotRemaining(
  oldQuantity: number,
  oldRemaining: number,
  newQuantity: number
): { nextRemaining: number; issuedQty: number; minQuantity: number } {
  const issuedQty = Math.max(0, oldQuantity - oldRemaining);
  const minQuantity = issuedQty;
  const nextRemaining = newQuantity - issuedQty;
  return { nextRemaining, issuedQty, minQuantity };
}