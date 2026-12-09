import { useEffect } from 'react';
import { useRouter } from 'next/router';

export default function RedirectHrPayroll() {
  const router = useRouter();
  useEffect(() => {
    void router.replace('/finance/payroll');
  }, [router]);
  return null;
}
