import { useEffect } from 'react';
import { useRouter } from 'next/router';

export default function RedirectHrPayslip() {
  const router = useRouter();
  useEffect(() => {
    if (router.query.id && router.query.employeeId) {
      void router.replace(`/finance/payroll/${router.query.id}/payslip/${router.query.employeeId}`);
    }
  }, [router]);
  return null;
}
