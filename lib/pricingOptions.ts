// Shared Pricing Options and money calculation helpers for Proforma & Job Card Operations

export type PricingOptionCode =
  | 'SEPARATE'
  | 'AGGREGATE_SERVICES_SEPARATE_PARTS'
  | 'SEPARATE_SERVICES_AGGREGATE_PARTS'
  | 'AGGREGATE_BOTH'
  | 'TOTAL';

export interface PricingOptionDefinition {
  code: PricingOptionCode;
  label: string;
  aggregateServices: boolean;
  aggregateParts: boolean;
  singleTotal: boolean;
}

export const PRICING_OPTIONS: PricingOptionDefinition[] = [
  {
    code: 'SEPARATE',
    label: 'Separate pricing for each Services and Parts',
    aggregateServices: false,
    aggregateParts: false,
    singleTotal: false,
  },
  {
    code: 'AGGREGATE_SERVICES_SEPARATE_PARTS',
    label: 'Aggregate pricing for Services and Separate pricing for each Parts',
    aggregateServices: true,
    aggregateParts: false,
    singleTotal: false,
  },
  {
    code: 'SEPARATE_SERVICES_AGGREGATE_PARTS',
    label: 'Separate pricing for each Services and Aggregate pricing for Parts',
    aggregateServices: false,
    aggregateParts: true,
    singleTotal: false,
  },
  {
    code: 'AGGREGATE_BOTH',
    label: 'Aggregate pricing for Services and Aggregate pricing for Parts',
    aggregateServices: true,
    aggregateParts: true,
    singleTotal: false,
  },
  {
    code: 'TOTAL',
    label: 'Total pricing for Services and Parts',
    aggregateServices: true,
    aggregateParts: true,
    singleTotal: true,
  },
];

export function getPricingOptionMeta(code?: string): PricingOptionDefinition {
  return (
    PRICING_OPTIONS.find((opt) => opt.code === code) ||
    PRICING_OPTIONS.find((opt) => opt.label === code) ||
    PRICING_OPTIONS[0]
  );
}

export interface ServiceLineLike {
  cost?: number;
  totalPrice?: number;
}

export interface PartLineLike {
  quantity?: number;
  unitPrice?: number;
  totalPrice?: number;
}

export interface CalculatedTotals {
  labourSubtotal: number;
  partsSubtotal: number;
  subTotal: number;
  vatAmount: number;
  grandTotal: number;
}

export function calculatePricingTotals(params: {
  pricingOption?: string;
  services: ServiceLineLike[];
  parts: PartLineLike[];
  aggregateServicesTotal?: number;
  aggregatePartsTotal?: number;
  aggregateCombinedTotal?: number;
  fuelLubricants?: number;
}): CalculatedTotals {
  const meta = getPricingOptionMeta(params.pricingOption);
  const fuel = Number(params.fuelLubricants) || 0;

  if (meta.singleTotal) {
    const subTotal = Number(params.aggregateCombinedTotal) || 0;
    const vatAmount = parseFloat((subTotal * 0.15).toFixed(2));
    const grandTotal = parseFloat((subTotal + vatAmount + fuel).toFixed(2));
    return {
      labourSubtotal: subTotal,
      partsSubtotal: 0,
      subTotal,
      vatAmount,
      grandTotal,
    };
  }

  const lineLabourSum = params.services.reduce(
    (sum, s) => sum + (Number(s.cost ?? s.totalPrice) || 0),
    0
  );
  const linePartsSum = params.parts.reduce((sum, p) => {
    const qty = Number(p.quantity) || 1;
    const unit = Number(p.unitPrice) || 0;
    const tp = p.totalPrice !== undefined ? Number(p.totalPrice) : qty * unit;
    return sum + (tp || 0);
  }, 0);

  const labourSubtotal = meta.aggregateServices
    ? Number(params.aggregateServicesTotal) || 0
    : lineLabourSum;

  const partsSubtotal = meta.aggregateParts
    ? Number(params.aggregatePartsTotal) || 0
    : linePartsSum;

  const subTotal = parseFloat((labourSubtotal + partsSubtotal).toFixed(2));
  const vatAmount = parseFloat((subTotal * 0.15).toFixed(2));
  const grandTotal = parseFloat((subTotal + vatAmount + fuel).toFixed(2));

  return {
    labourSubtotal,
    partsSubtotal,
    subTotal,
    vatAmount,
    grandTotal,
  };
}
