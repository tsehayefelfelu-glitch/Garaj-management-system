import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import Link from 'next/link';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';
import { useToast, confirmModal } from '@/context/ToastContext';
import ConditionsModal from '@/components/JobCards/ConditionsModal';
import ServicePricingModal, { PricedServiceItem } from '@/components/JobCards/ServicePricingModal';
import PartRequisitionModal, { RequisitionPartItem } from '@/components/Shared/PartRequisitionModal';
import NumberInput from '@/components/Shared/NumberInput';
import {
  PRICING_OPTIONS,
  getPricingOptionMeta,
  calculatePricingTotals,
  PricingOptionCode,
} from '@/lib/pricingOptions';
import { ALL_CONDITION_ITEMS } from '@/lib/vehicleAndConditions';

export default function JobCardDetailPage() {
  const { toast } = useToast();
  const router = useRouter();
  const { id } = router.query;
  const { user } = useAuth();
  const isMechanic = user?.role === 'MECHANIC';

  const [jobCard, setJobCard] = useState<any>(null);
  const [previousCards, setPreviousCards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Collapsible Customer / Vehicle info summary bars
  const [showCustomerInfo, setShowCustomerInfo] = useState(false);
  const [showVehicleInfo, setShowVehicleInfo] = useState(false);

  // Previous Job Cards table controls (Screenshot 7)
  const [prevLimit, setPrevLimit] = useState(10);
  const [prevSearch, setPrevSearch] = useState('');
  const [prevPage, setPrevPage] = useState(1);

  // Job Card Information & Pricing state (Screenshots 8, 9, 10)
  const [pricingOption, setPricingOption] = useState<PricingOptionCode>('SEPARATE');
  const [skipCardNumber, setSkipCardNumber] = useState(false);
  const [cardNumber, setCardNumber] = useState('');
  const [odoMeter, setOdoMeter] = useState('0');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedConditions, setSelectedConditions] = useState<string[]>([...ALL_CONDITION_ITEMS]);
  const [servicesList, setServicesList] = useState<PricedServiceItem[]>([]);
  const [partsList, setPartsList] = useState<RequisitionPartItem[]>([]);

  // Aggregate pricing inputs
  const [aggregateServicesTotal, setAggregateServicesTotal] = useState<number>(0);
  const [aggregatePartsTotal, setAggregatePartsTotal] = useState<number>(0);
  const [aggregateCombinedTotal, setAggregateCombinedTotal] = useState<number>(0);

  // Modals
  const [showConditionsModal, setShowConditionsModal] = useState(false);
  const [showServicesModal, setShowServicesModal] = useState(false);
  const [showPartsModal, setShowPartsModal] = useState(false);

  // Accept Payment / Terminate Modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [paymentStatus, setPaymentStatus] = useState('PAID');
  const [customFsNumber, setCustomFsNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [terminating, setTerminating] = useState(false);

  useEffect(() => {
    if (id) {
      fetchCardDetails();
    }
  }, [id]);

  useEffect(() => {
    if (router.query.action === 'close') {
      setShowPaymentModal(true);
    }
  }, [router.query]);

  const fetchCardDetails = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`/api/job-cards/${id}`);
      const jc = res.data;
      setJobCard(jc);

      const resolvedOpt = getPricingOptionMeta(jc.pricingOption).code;
      setPricingOption(resolvedOpt);
      setSkipCardNumber(Boolean(jc.skipCardNumber));
      setCardNumber(jc.skipCardNumber ? '' : jc.cardNumber || '');
      setOdoMeter(String(jc.odoMeter ?? 0));
      setEntryDate(
        jc.entryDate ? new Date(jc.entryDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10)
      );

      if (jc.conditions) {
        try {
          const parsed = JSON.parse(jc.conditions);
          if (Array.isArray(parsed)) setSelectedConditions(parsed);
        } catch {
          // ignore
        }
      }

      setServicesList(
        (jc.services || []).map((s: any) => ({
          id: s.id,
          description: s.description,
          category: s.category || '',
          cost: Number(s.cost) || 0,
          status: s.status || 'PENDING',
        }))
      );

      setPartsList(
        (jc.parts || []).map((p: any) => ({
          partId: p.partId || null,
          partName: p.partName,
          partNumber: p.partNumber || '',
          category: p.category || '',
          quantity: Number(p.quantity) || 1,
          unitPrice: Number(p.unitPrice) || 0,
          totalPrice: Number(p.totalPrice) || 0,
        }))
      );

      setAggregateServicesTotal(Number(jc.labourSubtotal) || 0);
      setAggregatePartsTotal(Number(jc.partsSubtotal) || 0);
      setAggregateCombinedTotal(Number(jc.subTotal) || 0);

      // Load Previous Job Cards for same vehicle / customer (Screenshot 7)
      if (jc.vehicleId || jc.customerId) {
        const prevRes = await axios.get('/api/job-cards', {
          params: {
            vehicleId: jc.vehicleId || undefined,
            customerId: !jc.vehicleId ? jc.customerId : undefined,
            excludeId: jc.id,
          },
        });
        setPreviousCards(prevRes.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const pricingMeta = getPricingOptionMeta(pricingOption);
  const totals = calculatePricingTotals({
    pricingOption,
    services: servicesList,
    parts: partsList,
    aggregateServicesTotal,
    aggregatePartsTotal,
    aggregateCombinedTotal,
    fuelLubricants: jobCard?.fuelLubricants || 0,
  });

  const persistCardUpdates = async (silent = false) => {
    setSaving(true);
    try {
      const res = await axios.put(`/api/job-cards/${id}`, {
        pricingOption,
        skipCardNumber,
        cardNumber: skipCardNumber ? undefined : cardNumber.trim() || undefined,
        odoMeter: parseInt(odoMeter, 10) || 0,
        entryDate,
        conditions: selectedConditions,
        services: servicesList,
        parts: partsList,
        aggregateServicesTotal,
        aggregatePartsTotal,
        aggregateCombinedTotal,
      });
      setJobCard(res.data);
      if (!silent) {
        toast.success('Job Card pricing, services, and parts saved successfully!');
      }
      return true;
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save Job Card');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleAcceptPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setTerminating(true);
    try {
      // Sync latest service/part calculations before finalizing payment
      const savedOk = await persistCardUpdates(true);
      if (!savedOk) {
        setTerminating(false);
        return;
      }

      const res = await axios.post(`/api/job-cards/${id}/terminate`, {
        paymentMethod,
        paymentStatus,
        customFsNumber: customFsNumber || undefined,
      });

      toast.success('Payment accepted & Official Attachment Cash Invoice generated!');
      setShowPaymentModal(false);
      await fetchCardDetails();
      if (res.data.invoice?.id) {
        window.open(`/invoices/${res.data.invoice.id}/print`, '_blank');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to accept payment');
    } finally {
      setTerminating(false);
    }
  };

  const handleDeleteCard = async () => {
    const ok = await confirmModal(
      'Are you sure you want to delete this Job Card? Any requisitioned parts will be refunded to store.',
      'Delete Job Card',
      'error',
      'Yes, Delete Job Card',
      'Cancel'
    );
    if (!ok) return;

    try {
      await axios.delete(`/api/job-cards/${id}`);
      toast.success('Job Card deleted successfully');
      router.push('/job-cards');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete card');
    }
  };

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" role="status"></div>
        <p className="mt-2 text-muted">Loading Job Card...</p>
      </div>
    );
  }

  if (!jobCard) {
    return <div className="alert alert-danger">Job Card not found.</div>;
  }

  const invoice = jobCard.invoices?.[0];
  const attachmentUrl = invoice ? `/invoices/${invoice.id}/print` : `/job-cards/${jobCard.id}/print`;

  // Filter & paginate Previous Job Cards
  const filteredPrev = previousCards.filter((pc) => {
    const q = prevSearch.toLowerCase().trim();
    if (!q) return true;
    const srvMatch = pc.services?.some((s: any) =>
      (s.description || '').toLowerCase().includes(q)
    );
    return (
      (pc.cardNumber || '').toLowerCase().includes(q) ||
      String(pc.odoMeter || '').includes(q) ||
      (pc.status || '').toLowerCase().includes(q) ||
      srvMatch
    );
  });
  const totalPrevPages = Math.max(1, Math.ceil(filteredPrev.length / prevLimit));
  const safePrevPage = Math.min(prevPage, totalPrevPages);
  const prevStartIdx = (safePrevPage - 1) * prevLimit;
  const paginatedPrev = filteredPrev.slice(prevStartIdx, prevStartIdx + prevLimit);

  const sectionCardStyle: React.CSSProperties = {
    backgroundColor: '#f1f3f5',
    border: '1px solid #d1d5db',
    borderRadius: '4px',
  };

  const sectionHeaderStyle: React.CSSProperties = {
    backgroundColor: '#ebedf0',
    borderBottom: '1px solid #d1d5db',
    cursor: 'pointer',
    userSelect: 'none',
  };

  return (
    <>
      <Head>
        <title>
          {jobCard.skipCardNumber ? 'Job Card' : jobCard.cardNumber} | Wise Digital Garage System
        </title>
      </Head>

      <div className="container-fluid p-0 d-flex flex-column gap-3">
        {/* Top bar summary */}
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div className="d-flex align-items-center gap-2">
            <Link href="/job-cards" className="btn btn-sm btn-outline-secondary">
              <i className="bi bi-arrow-left"></i> Back
            </Link>
            <span className={`badge ${jobCard.status === 'ACTIVE' ? 'bg-primary' : 'bg-secondary'}`}>
              {jobCard.status}
            </span>
            {!isMechanic && (
              <span
                className={`badge ${
                  jobCard.paymentStatus === 'PAID'
                    ? 'bg-success'
                    : jobCard.paymentStatus === 'CREDIT'
                    ? 'bg-info text-dark'
                    : 'bg-warning text-dark'
                }`}
              >
                {jobCard.paymentStatus}
              </span>
            )}
          </div>

          {!isMechanic && (
            <div className="d-flex gap-2">
              <Link href={`/job-cards/${jobCard.id}/edit`} className="btn btn-outline-warning btn-sm">
                <i className="bi bi-pencil-square me-1"></i> Edit Details
              </Link>
              <button
                type="button"
                className="btn btn-outline-danger btn-sm"
                onClick={handleDeleteCard}
                title="Delete Card"
              >
                <i className="bi bi-trash"></i>
              </button>
            </div>
          )}
        </div>

        {/* Collapsible Customer Information Bar */}
        <div style={sectionCardStyle}>
          <div
            className="px-4 py-2 d-flex justify-content-between align-items-center"
            style={{
              ...sectionHeaderStyle,
              borderBottom: showCustomerInfo ? '1px solid #d1d5db' : 'none',
            }}
            onClick={() => setShowCustomerInfo(!showCustomerInfo)}
          >
            <span className="fw-semibold" style={{ color: '#0284c7' }}>
              Customer Information / {jobCard.customer?.name}
            </span>
            <i className={`bi bi-chevron-${showCustomerInfo ? 'up' : 'down'} small text-secondary`}></i>
          </div>
          {showCustomerInfo && (
            <div className="p-3 bg-white small row g-2 m-0">
              <div className="col-md-3">
                <strong>Name:</strong> {jobCard.customer?.name}
              </div>
              <div className="col-md-3">
                <strong>Phone:</strong> {jobCard.customer?.phone}
              </div>
              <div className="col-md-2">
                <strong>Type:</strong>{' '}
                {jobCard.customer?.customerType === 'COMPANY' ? 'Company' : 'Individual'}
              </div>
              <div className="col-md-2">
                <strong>TIN:</strong> {jobCard.customer?.tinNumber || 'N/A'}
              </div>
              <div className="col-md-2">
                <strong>Withholds:</strong> {jobCard.customer?.withholds ? 'Yes' : 'No'} |{' '}
                <strong>Voucher:</strong> {jobCard.customer?.governmentVoucher ? 'Yes' : 'No'}
              </div>
            </div>
          )}
        </div>

        {/* Collapsible Vehicle Information Bar */}
        <div style={sectionCardStyle}>
          <div
            className="px-4 py-2 d-flex justify-content-between align-items-center"
            style={{
              ...sectionHeaderStyle,
              borderBottom: showVehicleInfo ? '1px solid #d1d5db' : 'none',
            }}
            onClick={() => setShowVehicleInfo(!showVehicleInfo)}
          >
            <span className="fw-semibold" style={{ color: '#0284c7' }}>
              Vehicle Information / {jobCard.vehicle?.plateNumber || 'Skipped Plate'}
            </span>
            <i className={`bi bi-chevron-${showVehicleInfo ? 'up' : 'down'} small text-secondary`}></i>
          </div>
          {showVehicleInfo && (
            <div className="p-3 bg-white small row g-2 m-0">
              <div className="col-md-3">
                <strong>Plate Number:</strong> {jobCard.vehicle?.plateNumber || 'Skipped'}
              </div>
              <div className="col-md-3">
                <strong>Make &amp; Model:</strong> {jobCard.vehicle?.make} {jobCard.vehicle?.model}
              </div>
              <div className="col-md-6">
                <strong>Chassis No:</strong> {jobCard.vehicle?.chassisNumber || 'N/A'}
              </div>
            </div>
          )}
        </div>

        {/* PREVIOUS JOB CARDS TABLE (Matching Screenshot 7) */}
        <div style={sectionCardStyle}>
          <div className="px-4 py-3" style={{ ...sectionHeaderStyle, cursor: 'default' }}>
            <span className="fw-semibold" style={{ color: '#0284c7', textDecoration: 'underline' }}>
              Previous Job Cards
            </span>
          </div>

          <div className="p-3 bg-white">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <div className="d-flex align-items-center gap-2 small text-secondary">
                <span>Show</span>
                <select
                  className="form-select form-select-sm"
                  style={{ width: '75px' }}
                  value={prevLimit}
                  onChange={(e) => {
                    setPrevLimit(parseInt(e.target.value, 10) || 10);
                    setPrevPage(1);
                  }}
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
                <span>entries</span>
              </div>

              <div className="d-flex align-items-center gap-2 small text-secondary">
                <span>Search:</span>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  style={{ width: '190px' }}
                  value={prevSearch}
                  onChange={(e) => {
                    setPrevSearch(e.target.value);
                    setPrevPage(1);
                  }}
                />
              </div>
            </div>

            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0" style={{ fontSize: '0.85rem' }}>
                <thead style={{ borderBottom: '2px solid #94a3b8' }}>
                  <tr>
                    <th>Card Number</th>
                    <th>Entry Date</th>
                    <th>Odo meter</th>
                    <th>Status</th>
                    <th>Services</th>
                    <th className="text-center" style={{ width: '80px' }}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedPrev.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center text-muted py-3">
                        No previous job cards found for this vehicle.
                      </td>
                    </tr>
                  ) : (
                    paginatedPrev.map((pc) => (
                      <tr key={pc.id}>
                        <td>{pc.skipCardNumber ? 'Skipped' : pc.cardNumber}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {pc.entryDate ? new Date(pc.entryDate).toISOString().slice(0, 10) : ''}
                        </td>
                        <td>{pc.odoMeter}</td>
                        <td>{pc.status === 'TERMINATED' ? 'Terminated' : 'New'}</td>
                        <td>
                          {pc.services && pc.services.length > 0 ? (
                            <ul className="mb-0 ps-3">
                              {pc.services.map((srv: any) => (
                                <li key={srv.id}>{srv.description}</li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>
                        <td className="text-center">
                          <Link
                            href={`/job-cards/${pc.id}`}
                            className="btn btn-warning text-white btn-sm"
                            style={{ padding: '4px 8px' }}
                            title="Open Card"
                          >
                            <i className="bi bi-pencil-square"></i>
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="d-flex justify-content-between align-items-center mt-3 pt-2 border-top small text-secondary">
              <div>
                Showing {filteredPrev.length === 0 ? 0 : prevStartIdx + 1} to{' '}
                {Math.min(prevStartIdx + prevLimit, filteredPrev.length)} of {filteredPrev.length} entries
              </div>
              <div className="d-flex align-items-center gap-1">
                <button
                  type="button"
                  className="btn btn-sm btn-link text-decoration-none text-secondary"
                  disabled={safePrevPage <= 1}
                  onClick={() => setPrevPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <span className="btn btn-sm btn-light border fw-semibold text-dark">{safePrevPage}</span>
                <button
                  type="button"
                  className="btn btn-sm btn-link text-decoration-none text-secondary"
                  disabled={safePrevPage >= totalPrevPages}
                  onClick={() => setPrevPage((p) => Math.min(totalPrevPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* JOB CARD INFORMATION WITH PRICING, SERVICES & PART REQUISITION (Screenshots 8, 9, 10) */}
        <div style={sectionCardStyle}>
          <div className="px-4 py-3" style={{ ...sectionHeaderStyle, cursor: 'default' }}>
            <span className="fw-semibold text-dark">Job Card Information</span>
          </div>

          <div className="p-4">
            {/* Pricing Options (hidden for mechanic) */}
            {!isMechanic && (
              <div className="row mb-3 align-items-center">
                <div className="col-12 col-md-7">
                  <div className="row align-items-center">
                    <label className="col-4 col-md-3 col-form-label col-form-label-sm text-secondary fw-semibold">
                      Pricing Options
                    </label>
                    <div className="col-8 col-md-9">
                      <select
                        className="form-select form-select-sm bg-white"
                        value={pricingOption}
                        onChange={(e) => setPricingOption(e.target.value as PricingOptionCode)}
                      >
                        {PRICING_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Skip Card Number | Card Number | Odo Meter | Entry Date */}
            <div className="row g-3 align-items-center mb-4">
              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label
                    className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold"
                    htmlFor="opSkipCard"
                  >
                    Skip Card Number
                  </label>
                  <div className="col-8">
                    <input
                      id="opSkipCard"
                      type="checkbox"
                      className="form-check-input"
                      checked={skipCardNumber}
                      disabled={isMechanic}
                      onChange={(e) => {
                        setSkipCardNumber(e.target.checked);
                        if (e.target.checked) setCardNumber('');
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Card Number
                  </label>
                  <div className="col-8">
                    <input
                      type="text"
                      className="form-control form-control-sm bg-white"
                      value={skipCardNumber ? jobCard.cardNumber : cardNumber}
                      disabled={skipCardNumber || isMechanic}
                      onChange={(e) => setCardNumber(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Odo Meter
                  </label>
                  <div className="col-8">
                    <input
                      type="number"
                      className="form-control form-control-sm bg-white"
                      value={odoMeter}
                      disabled={isMechanic}
                      onChange={(e) => setOdoMeter(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Entry Date
                  </label>
                  <div className="col-8">
                    <input
                      type="date"
                      className="form-control form-control-sm bg-white"
                      value={entryDate}
                      disabled={isMechanic}
                      onChange={(e) => setEntryDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Aggregate Inputs if non-separate pricing option selected */}
            {!isMechanic && (pricingMeta.aggregateServices || pricingMeta.aggregateParts) && (
              <div className="row g-3 mb-3 p-3 bg-white border rounded-1">
                {pricingMeta.singleTotal ? (
                  <div className="col-12 col-md-4">
                    <label className="form-label small fw-bold text-primary mb-1">
                      Total Price (Services &amp; Parts) ETB
                    </label>
                    <NumberInput
                      min={0}
                      step="any"
                      allowDecimal
                      className="form-control form-control-sm"
                      value={aggregateCombinedTotal}
                      onValueChange={(val) => setAggregateCombinedTotal(Math.max(0, val))}
                    />
                  </div>
                ) : (
                  <>
                    {pricingMeta.aggregateServices && (
                      <div className="col-12 col-md-4">
                        <label className="form-label small fw-bold text-primary mb-1">
                          Aggregate Services Cost (ETB)
                        </label>
                        <NumberInput
                          min={0}
                          step="any"
                          allowDecimal
                          className="form-control form-control-sm"
                          value={aggregateServicesTotal}
                          onValueChange={(val) => setAggregateServicesTotal(Math.max(0, val))}
                        />
                      </div>
                    )}
                    {pricingMeta.aggregateParts && (
                      <div className="col-12 col-md-4">
                        <label className="form-label small fw-bold text-primary mb-1">
                          Aggregate Parts Price (ETB)
                        </label>
                        <NumberInput
                          min={0}
                          step="any"
                          allowDecimal
                          className="form-control form-control-sm"
                          value={aggregatePartsTotal}
                          onValueChange={(val) => setAggregatePartsTotal(Math.max(0, val))}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Modal Trigger Buttons: Conditions | Services | Part Requisitions (Screenshot 8) */}
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
              <div className="d-flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm px-3"
                  onClick={() => setShowConditionsModal(true)}
                >
                  Conditions{selectedConditions.length > 0 ? ` (${selectedConditions.length})` : ''}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm px-3"
                  onClick={() => setShowServicesModal(true)}
                >
                  Services{servicesList.length > 0 ? ` (${servicesList.length})` : ''}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm px-3"
                  onClick={() => setShowPartsModal(true)}
                >
                  Part Requisitions{partsList.length > 0 ? ` (${partsList.length})` : ''}
                </button>
              </div>

              {!isMechanic && (
                <div className="d-flex flex-wrap gap-3 small bg-white border rounded px-3 py-2">
                  <span>
                    Labour: <strong>ETB {totals.labourSubtotal.toLocaleString()}</strong>
                  </span>
                  <span>
                    Parts: <strong>ETB {totals.partsSubtotal.toLocaleString()}</strong>
                  </span>
                  <span>
                    Sub Total: <strong>ETB {totals.subTotal.toLocaleString()}</strong>
                  </span>
                  <span>
                    VAT (15%): <strong>ETB {totals.vatAmount.toLocaleString()}</strong>
                  </span>
                  <span className="text-primary fw-bold">
                    Grand Total: ETB {totals.grandTotal.toLocaleString()}
                  </span>
                </div>
              )}
            </div>

            {/* Bottom 3 Action Buttons matching Screenshot 8 */}
            <div className="d-flex flex-wrap gap-2 mt-2">
              {!isMechanic && (
                <button
                  type="button"
                  className="btn btn-info text-white btn-sm px-3 fw-semibold"
                  onClick={() => persistCardUpdates(false)}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Card'}
                </button>
              )}

              <Link
                href={attachmentUrl}
                target="_blank"
                className="btn btn-secondary btn-sm px-3 fw-semibold"
              >
                Preview Attachment
              </Link>

              {!isMechanic && (
                <button
                  type="button"
                  className="btn btn-success btn-sm px-3 fw-semibold"
                  onClick={() => setShowPaymentModal(true)}
                >
                  Accept Payment
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <ConditionsModal
        show={showConditionsModal}
        selectedConditions={selectedConditions}
        onChange={setSelectedConditions}
        onClose={() => setShowConditionsModal(false)}
      />

      <ServicePricingModal
        show={showServicesModal}
        services={servicesList}
        onChange={setServicesList}
        onClose={() => setShowServicesModal(false)}
        hideLinePrices={isMechanic || pricingMeta.aggregateServices}
      />

      <PartRequisitionModal
        show={showPartsModal}
        parts={partsList}
        onChange={setPartsList}
        onClose={() => setShowPartsModal(false)}
        hideLinePrices={isMechanic || pricingMeta.aggregateParts}
        enforceStockLimit={true}
      />

      {/* Accept Payment / Terminate Modal */}
      {showPaymentModal && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1070 }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-success text-white py-3">
                <h5 className="modal-title fw-bold">
                  <i className="bi bi-receipt me-2"></i> Accept Payment &amp; Issue Attachment Invoice
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowPaymentModal(false)}
                ></button>
              </div>

              <form onSubmit={handleAcceptPayment}>
                <div className="modal-body p-4">
                  <p className="small text-muted mb-3">
                    Accepting payment will save all calculated Services &amp; Part Requisitions, close the card as{' '}
                    <strong>Terminated</strong>, and generate the official <strong>Attachment Cash Invoice</strong>.
                  </p>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Payment Status</label>
                    <select
                      className="form-select form-select-sm"
                      value={paymentStatus}
                      onChange={(e) => setPaymentStatus(e.target.value)}
                    >
                      <option value="PAID">PAID - Fully Settled</option>
                      <option value="CREDIT">CREDIT - Add to Customer Credits</option>
                      <option value="UNPAID">UNPAID - Pending</option>
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Payment Method</label>
                    <select
                      className="form-select form-select-sm"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    >
                      <option value="CASH">Cash</option>
                      <option value="BANK">Bank Transfer / Telebirr / CBE</option>
                      <option value="CHEQUE">Cheque</option>
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Custom FS Number (Optional)</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Leave blank for automatic FS sequence"
                      value={customFsNumber}
                      onChange={(e) => setCustomFsNumber(e.target.value)}
                    />
                  </div>

                  <div className="p-3 bg-light rounded text-center">
                    <div className="small text-muted">Amount to Invoice</div>
                    <h4 className="fw-bold text-success mb-0">
                      ETB {totals.grandTotal.toLocaleString()}
                    </h4>
                  </div>
                </div>

                <div className="modal-footer bg-light">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowPaymentModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-success btn-sm px-4 fw-semibold"
                    disabled={terminating}
                  >
                    {terminating ? 'Processing...' : 'Accept Payment & Print Invoice'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
