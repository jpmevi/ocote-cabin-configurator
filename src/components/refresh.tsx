'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Asks the server again while a payment is being confirmed. Gives up after five minutes. */
export function Refresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    let left = 300 / seconds;
    const timer = setInterval(() => {
      if (document.hidden) return;
      router.refresh();
      if (--left <= 0) clearInterval(timer);
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
