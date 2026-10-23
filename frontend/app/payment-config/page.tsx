'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AppLayout } from '../../components/layout/AppLayout';
import { CreditCard, ArrowRight } from 'lucide-react';

export default function PaymentConfigPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/settings?tab=payments');
  }, [router]);

  return (
    <AppLayout>
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center p-6">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mb-4 animate-pulse">
          <CreditCard className="h-6 w-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Redirecting to Settings...
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
          Payment gateway configurations are now consolidated inside your Settings & Profile console.
        </p>
        <Link
          href="/settings?tab=payments"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition"
        >
          <span>Open Payment Gateways</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </AppLayout>
  );
}
