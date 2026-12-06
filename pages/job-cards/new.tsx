import React from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import JobCardForm from '@/components/JobCards/JobCardForm';

export default function NewJobCardPage() {
  const router = useRouter();
  const { customerId, vehicleId, mode } = router.query;
  const isTerminatedMode = mode === 'terminated';

  return (
    <>
      <Head>
        <title>{isTerminatedMode ? 'New Terminated Job Card' : 'New Job Card'} | Wise Digital Garage System</title>
      </Head>

      <div className="container-fluid p-0">
        {isTerminatedMode && (
          <div className="alert alert-success py-2 px-3 small mb-3 d-flex align-items-center justify-content-between">
            <span>
              <i className="bi bi-check2-circle me-2"></i>
              <strong>Terminated Job Card Mode:</strong> Saving will directly record this card under Terminated Cards.
            </span>
          </div>
        )}

        <JobCardForm
          mode="create"
          initialModeTerminated={isTerminatedMode}
          existingCustomerId={customerId ? String(customerId) : undefined}
          existingVehicleId={vehicleId ? String(vehicleId) : undefined}
        />
      </div>
    </>
  );
}
