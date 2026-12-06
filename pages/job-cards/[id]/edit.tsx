import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import axios from 'axios';
import JobCardForm from '@/components/JobCards/JobCardForm';

export default function EditJobCardPage() {
  const router = useRouter();
  const { id } = router.query;
  const [jobCard, setJobCard] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      axios
        .get(`/api/job-cards/${id}`)
        .then((res) => setJobCard(res.data))
        .catch(console.error)
        .finally(() => setLoading(false));
    }
  }, [id]);

  return (
    <>
      <Head>
        <title>Edit Card {jobCard?.cardNumber ? `- ${jobCard.cardNumber}` : ''} | Wise Digital Garage System</title>
      </Head>

      <div className="container-fluid p-0">
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status"></div>
            <p className="mt-2 text-muted small">Loading Job Card...</p>
          </div>
        ) : !jobCard ? (
          <div className="alert alert-danger">Job Card not found.</div>
        ) : (
          <JobCardForm mode="edit" existingJobCard={jobCard} />
        )}
      </div>
    </>
  );
}
