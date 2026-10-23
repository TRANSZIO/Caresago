'use client';

import React from 'react';
import { AppLayout } from '../../components/layout/AppLayout';
import { PageHeader } from '../../components/common/PageHeader';
import { useAuth } from '../../providers/AuthProvider';

export default function DashboardPage() {
  const { user} = useAuth();

  return (
    <AppLayout>
      <PageHeader
        title="Dashboard"
        description={`Welcome back, ${user?.username}! Here is a live overview of CareSago vending operations.`}
      />
    </AppLayout>
  );
}
