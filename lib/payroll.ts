export const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Ethiopian monthly employment income tax (Proclamation No. 979/2016 brackets).
 */
export function computeEthiopianIncomeTax(taxableIncome: number): number {
  if (taxableIncome <= 600) return 0;
  if (taxableIncome <= 1650) return round2(taxableIncome * 0.1 - 60);
  if (taxableIncome <= 3200) return round2(taxableIncome * 0.15 - 142.5);
  if (taxableIncome <= 5250) return round2(taxableIncome * 0.2 - 302.5);
  if (taxableIncome <= 7800) return round2(taxableIncome * 0.25 - 565);
  if (taxableIncome <= 10900) return round2(taxableIncome * 0.3 - 955);
  return round2(taxableIncome * 0.35 - 1500);
}

export interface PayrollCalculationInput {
  baseSalary: number;
  allowances: number;
  overtimePay: number;
  commissionPay: number;
  bonusPay: number;
  absenceDeduction: number;
  advanceDeduction: number;
  otherDeductions: number;
  taxExempt: boolean;
  pensionExempt: boolean;
  employmentType: string;
}

export function calculatePayrollLine(input: PayrollCalculationInput) {
  const grossPay = round2(
    input.baseSalary +
      input.allowances +
      input.overtimePay +
      input.commissionPay +
      input.bonusPay
  );

  // Pension applies on base salary for non-exempt permanent/contract employees
  const skipPension = input.pensionExempt || input.employmentType === 'DAILY_WORKER';
  const pensionableBase = Math.max(0, input.baseSalary - input.absenceDeduction);
  const employeePension = skipPension ? 0 : round2(pensionableBase * 0.07);
  const employerPension = skipPension ? 0 : round2(pensionableBase * 0.11);

  const taxableIncome = Math.max(0, grossPay - input.absenceDeduction);
  const incomeTax = input.taxExempt ? 0 : computeEthiopianIncomeTax(taxableIncome);

  const totalDeductions = round2(
    incomeTax +
      employeePension +
      input.advanceDeduction +
      input.absenceDeduction +
      input.otherDeductions
  );
  const netPay = round2(Math.max(0, grossPay - totalDeductions));

  return {
    grossPay,
    incomeTax,
    employeePension,
    employerPension,
    totalDeductions,
    netPay,
  };
}
