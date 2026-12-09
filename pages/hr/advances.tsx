import { useEffect } from 'react';
import { useRouter } from 'next/router';

export default function RedirectHrAdvances() {
  const router = useRouter();
  useEffect(() => {
    void router.replace('/finance/advances');
  }, [router]);
  return null;
}
