import { useEffect } from 'react';
import { useRouter } from 'next/router';

export default function RedirectHrPayrollDetail() {
  const router = useRouter();
  useEffect(() => {
    if (router.query.id) {
      void router.replace(`/finance/payroll/${router.query.id}`);
    }
  }, [router]);
  return null;
}
