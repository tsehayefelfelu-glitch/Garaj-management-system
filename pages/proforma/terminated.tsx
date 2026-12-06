import React from 'react';
import ProformaListView from '@/components/Proforma/ProformaListView';

export default function TerminatedProformasPage() {
  return <ProformaListView pageTitle="Terminated Proformas" fixedStatus="TERMINATED" />;
}
