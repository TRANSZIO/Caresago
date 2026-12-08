'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';
import { AppLayout } from '../../../../components/layout/AppLayout';
import { MachineForm } from '../../../../components/machines/MachineForm';
import { vendingService } from '../../../../services/vending.service';

export default function EditMachinePage() {
  const params = useParams();
  const machineIdParam = params?.id as string;
  const id = parseInt(machineIdParam, 10);

  const { data: machine, isLoading, isError } = useQuery({
    queryKey: ['machine-details', id],
    queryFn: () => vendingService.getMachineById(id),
    enabled: !!id && !isNaN(id),
  });

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
          <RefreshCw className="h-8 w-8 animate-spin text-teal-500" />
          <span className="text-xs font-semibold">Loading machine parameters...</span>
        </div>
      </AppLayout>
    );
  }

  if (isError || !machine) {
    return (
      <AppLayout>
        <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 text-center space-y-4">
          <AlertTriangle className="h-10 w-10 text-red-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Machine Not Found</h2>
          <p className="text-xs text-slate-500">
            The machine hardware unit does not exist or you do not have authorization to edit it.
          </p>
          <Link
            href="/machines"
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold hover:bg-slate-300 dark:hover:bg-slate-700 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Machines
          </Link>
        </div>
      </AppLayout>
    );
  }

  return <MachineForm mode="edit" initialMachine={machine} />;
}
