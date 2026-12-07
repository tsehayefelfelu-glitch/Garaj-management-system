export interface PurchaseRequestItemInput {
  partNumber?: string | null;
  partName: string;
  category?: string | null;
  unit?: string;
  currentStock?: number;
  requestedQty: number;
  estimatedUnitPrice?: number;
  remarks?: string | null;
}

export function normalizePurchaseRequestItems(items: unknown) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one purchase request item is required');
  }

  const normalized = items.map((value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Each purchase request item must be an object');
    }
    const item = value as PurchaseRequestItemInput;
    const partName = typeof item.partName === 'string' ? item.partName.trim() : '';
    const requestedQty = Number(item.requestedQty);
    const currentStock = Number(item.currentStock ?? 0);
    const estimatedUnitPrice = Number(item.estimatedUnitPrice ?? 0);
    const partNumber = typeof item.partNumber === 'string' ? item.partNumber.trim() : '';
    const category = typeof item.category === 'string' ? item.category.trim() : '';
    const unit = typeof item.unit === 'string' ? item.unit.trim() : '';
    const remarks = typeof item.remarks === 'string' ? item.remarks.trim() : '';

    if (!partName) throw new Error('Part name is required for every item');
    if (!Number.isInteger(requestedQty) || requestedQty <= 0) {
      throw new Error(`Requested quantity for "${partName}" must be a positive whole number`);
    }
    if (!Number.isInteger(currentStock) || currentStock < 0) {
      throw new Error(`Current stock for "${partName}" must be a non-negative whole number`);
    }
    if (!Number.isFinite(estimatedUnitPrice) || estimatedUnitPrice < 0) {
      throw new Error(`Estimated unit price for "${partName}" must be non-negative`);
    }

    return {
      partNumber: partNumber || null,
      partName,
      category: category || null,
      unit: unit || 'Pcs',
      currentStock,
      requestedQty,
      estimatedUnitPrice,
      totalEstimatedPrice: requestedQty * estimatedUnitPrice,
      remarks: remarks || null,
    };
  });

  return {
    items: normalized,
    totalEstimatedAmount: normalized.reduce((total, item) => total + item.totalEstimatedPrice, 0),
  };
}
