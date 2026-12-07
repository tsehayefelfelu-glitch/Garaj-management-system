export const HR_ALLOWED_ROLES = ['ADMIN', 'MANAGER'];
export const EMPLOYMENT_TYPES = ['PERMANENT', 'CONTRACT', 'DAILY_WORKER', 'INTERN'] as const;
export const EMPLOYEE_STATUSES = ['ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TERMINATED'] as const;
export const GENDERS = ['MALE', 'FEMALE'] as const;

export function parseOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

export function parseOptionalDate(value: unknown, fieldLabel: string): Date | null {
  if (value === undefined || value === null || value === '') return null;
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`${fieldLabel} is invalid`);
  }
  return parsed;
}

export function parseNonNegativeNumber(value: unknown, fieldLabel: string, fallback = 0): number {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`${fieldLabel} must be a non-negative number`);
  }
  return num;
}

export function parseEmployeePayload(body: Record<string, unknown>, isUpdate = false) {
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : '';

  if (!isUpdate || body.fullName !== undefined) {
    if (!fullName) throw new Error('Full name is required');
  }
  if (!isUpdate || body.phone !== undefined) {
    if (!phone) throw new Error('Phone number is required');
  }
  if (!isUpdate || body.jobTitle !== undefined) {
    if (!jobTitle) throw new Error('Job title is required');
  }

  const employmentType =
    body.employmentType === undefined
      ? isUpdate
        ? undefined
        : 'PERMANENT'
      : String(body.employmentType).toUpperCase();
  if (employmentType && !EMPLOYMENT_TYPES.includes(employmentType as any)) {
    throw new Error('Invalid employment type');
  }

  const status =
    body.status === undefined
      ? isUpdate
        ? undefined
        : 'ACTIVE'
      : String(body.status).toUpperCase();
  if (status && !EMPLOYEE_STATUSES.includes(status as any)) {
    throw new Error('Invalid employee status');
  }

  const genderRaw = body.gender === undefined ? undefined : parseOptionalString(body.gender);
  const gender = genderRaw ? genderRaw.toUpperCase() : genderRaw === null ? null : undefined;
  if (gender && !GENDERS.includes(gender as any)) {
    throw new Error('Gender must be MALE or FEMALE');
  }

  const hireDate =
    body.hireDate === undefined
      ? isUpdate
        ? undefined
        : new Date()
      : parseOptionalDate(body.hireDate, 'Hire date') || new Date();

  const commissionRate =
    body.commissionRate === undefined
      ? isUpdate
        ? undefined
        : 0
      : parseNonNegativeNumber(body.commissionRate, 'Commission rate');
  if (commissionRate !== undefined && commissionRate > 100) {
    throw new Error('Commission rate cannot exceed 100%');
  }

  return {
    ...(body.fullName !== undefined ? { fullName } : {}),
    ...(body.phone !== undefined ? { phone } : {}),
    ...(body.jobTitle !== undefined ? { jobTitle } : {}),
    ...(body.userId !== undefined ? { userId: parseOptionalString(body.userId) } : {}),
    ...(body.departmentId !== undefined ? { departmentId: parseOptionalString(body.departmentId) } : {}),
    ...(body.shiftId !== undefined ? { shiftId: parseOptionalString(body.shiftId) } : {}),
    ...(body.emergencyContact !== undefined
      ? { emergencyContact: parseOptionalString(body.emergencyContact) }
      : {}),
    ...(body.emergencyPhone !== undefined ? { emergencyPhone: parseOptionalString(body.emergencyPhone) } : {}),
    ...(gender !== undefined ? { gender } : {}),
    ...(body.dateOfBirth !== undefined
      ? { dateOfBirth: parseOptionalDate(body.dateOfBirth, 'Date of birth') }
      : {}),
    ...(body.address !== undefined ? { address: parseOptionalString(body.address) } : {}),
    ...(body.nationalId !== undefined ? { nationalId: parseOptionalString(body.nationalId) } : {}),
    ...(body.tinNumber !== undefined ? { tinNumber: parseOptionalString(body.tinNumber) } : {}),
    ...(body.pensionNumber !== undefined ? { pensionNumber: parseOptionalString(body.pensionNumber) } : {}),
    ...(employmentType !== undefined ? { employmentType } : {}),
    ...(status !== undefined ? { status } : {}),
    ...(hireDate !== undefined ? { hireDate } : {}),
    ...(body.probationEndDate !== undefined
      ? { probationEndDate: parseOptionalDate(body.probationEndDate, 'Probation end date') }
      : {}),
    ...(body.contractEndDate !== undefined
      ? { contractEndDate: parseOptionalDate(body.contractEndDate, 'Contract end date') }
      : {}),
    ...(body.terminationDate !== undefined
      ? { terminationDate: parseOptionalDate(body.terminationDate, 'Termination date') }
      : {}),
    ...(body.baseSalary !== undefined
      ? { baseSalary: parseNonNegativeNumber(body.baseSalary, 'Base salary') }
      : {}),
    ...(body.transportAllowance !== undefined
      ? { transportAllowance: parseNonNegativeNumber(body.transportAllowance, 'Transport allowance') }
      : {}),
    ...(body.housingAllowance !== undefined
      ? { housingAllowance: parseNonNegativeNumber(body.housingAllowance, 'Housing allowance') }
      : {}),
    ...(body.otherAllowance !== undefined
      ? { otherAllowance: parseNonNegativeNumber(body.otherAllowance, 'Other allowance') }
      : {}),
    ...(commissionRate !== undefined ? { commissionRate } : {}),
    ...(body.taxExempt !== undefined ? { taxExempt: Boolean(body.taxExempt) } : {}),
    ...(body.pensionExempt !== undefined ? { pensionExempt: Boolean(body.pensionExempt) } : {}),
    ...(body.bankName !== undefined ? { bankName: parseOptionalString(body.bankName) } : {}),
    ...(body.bankAccount !== undefined ? { bankAccount: parseOptionalString(body.bankAccount) } : {}),
    ...(body.notes !== undefined ? { notes: parseOptionalString(body.notes) } : {}),
  };
}
