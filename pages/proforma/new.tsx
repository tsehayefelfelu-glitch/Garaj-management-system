import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import axios from 'axios';
import { useToast } from '@/context/ToastContext';
import SearchableSelect from '@/components/Shared/SearchableSelect';
import PartRequisitionModal, { RequisitionPartItem } from '@/components/Shared/PartRequisitionModal';
import {
  PRICING_OPTIONS,
  getPricingOptionMeta,
  calculatePricingTotals,
  PricingOptionCode,
} from '@/lib/pricingOptions';
import { VEHICLE_MAKES } from '@/lib/vehicleAndConditions';

interface ProformaServiceRow {
  description: string;
  category?: string;
  cost: number;
}

export default function NewProformaPage() {
  const { toast } = useToast();
  const router = useRouter();
  const { customerId: qCustId, vehicleId: qVehId } = router.query;

  const [customers, setCustomers] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [servicesCatalog, setServicesCatalog] = useState<any[]>([]);

  // Card 1: Proforma Information (Images 1 & 4)
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newPlateNumber, setNewPlateNumber] = useState('');
  const [newVehicleMake, setNewVehicleMake] = useState('Toyota');
  const [proformaDate, setProformaDate] = useState(new Date().toISOString().slice(0, 10));
  const [deliveryDays, setDeliveryDays] = useState<number>(0);
  const [note, setNote] = useState('');
  const [proformaInfoOpen, setProformaInfoOpen] = useState(true);

  // Card 2: Services and Products (Images 2, 3, 5)
  const [servicesProductsOpen, setServicesProductsOpen] = useState(true);
  const [pricingOption, setPricingOption] = useState<PricingOptionCode>('SEPARATE');
  const [servicesList, setServicesList] = useState<ProformaServiceRow[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [customServiceDesc, setCustomServiceDesc] = useState('');
  const [serviceLabourCost, setServiceLabourCost] = useState<number>(0);

  // Part Requisition Modal
  const [partsList, setPartsList] = useState<RequisitionPartItem[]>([]);
  const [showPartsModal, setShowPartsModal] = useState(false);

  // Aggregate / Total price inputs when non-separate pricing option is chosen
  const [aggregateServicesTotal, setAggregateServicesTotal] = useState<number>(0);
  const [aggregatePartsTotal, setAggregatePartsTotal] = useState<number>(0);
  const [aggregateCombinedTotal, setAggregateCombinedTotal] = useState<number>(0);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      axios.get('/api/customers'),
      axios.get('/api/vehicles'),
      axios.get('/api/services'),
    ])
      .then(([custRes, vehRes, svcRes]) => {
        setCustomers(custRes.data || []);
        setVehicles(vehRes.data || []);
        setServicesCatalog(svcRes.data || []);
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (qCustId) setSelectedCustomerId(String(qCustId));
    if (qVehId) setSelectedVehicleId(String(qVehId));
  }, [qCustId, qVehId]);

  const isNewCustomer = selectedCustomerId === 'NEW';
  const isNewVehicle = isNewCustomer || selectedVehicleId === 'NEW';

  const selectedCustomerObj = customers.find((c) => c.id === selectedCustomerId);
  const customerVehicles =
    selectedCustomerId && !isNewCustomer
      ? vehicles.filter((v) => v.customerId === selectedCustomerId)
      : [];
  const selectedVehicleObj = vehicles.find((v) => v.id === selectedVehicleId);
  const customerPreview = isNewCustomer ? newCustomerName : selectedCustomerObj?.name;
  const vehiclePreview = isNewVehicle
    ? newPlateNumber
    : selectedVehicleObj?.plateNumber || (selectedVehicleObj ? 'Skipped Plate' : '');

  const customerOptions = [
    { value: 'NEW', label: 'New Customer' },
    ...customers.map((c) => ({
      value: c.id,
      label: c.name,
      subLabel: c.phone,
    })),
  ];

  const vehicleOptions = isNewCustomer
    ? [{ value: 'NEW', label: 'New Vehicle' }]
    : [
        ...(selectedCustomerId ? [{ value: 'NEW', label: 'New Vehicle' }] : []),
        ...(selectedCustomerId ? customerVehicles : vehicles).map((v) => ({
          value: v.id,
          label: `${v.plateNumber || 'Skipped'} (${v.make}${v.model ? ` ${v.model}` : ''})`,
        })),
      ];

  const serviceOptions = servicesCatalog.map((s) => ({
    value: s.id,
    label: s.name,
    subLabel: s.category,
  }));

  const handleCustomerChange = (val: string) => {
    setSelectedCustomerId(val);
    if (val === 'NEW') {
      setSelectedVehicleId('NEW');
      return;
    }
    const custVehs = vehicles.filter((v) => v.customerId === val);
    if (custVehs.length > 0) {
      setSelectedVehicleId(custVehs[0].id);
    } else {
      setSelectedVehicleId('');
    }
  };

  const handleVehicleChange = (val: string) => {
    setSelectedVehicleId(val);
    if (val && val !== 'NEW' && !selectedCustomerId) {
      const veh = vehicles.find((v) => v.id === val);
      if (veh?.customerId) setSelectedCustomerId(veh.customerId);
    }
  };

  const pricingMeta = getPricingOptionMeta(pricingOption);

  const handleSelectServiceOption = (id: string) => {
    setSelectedServiceId(id);
    setCustomServiceDesc('');
    const found = servicesCatalog.find((s) => s.id === id);
    if (found && !pricingMeta.aggregateServices) {
      setServiceLabourCost(found.basePrice || 0);
    } else {
      setServiceLabourCost(0);
    }
  };

  const handleAddService = async () => {
    const costVal = pricingMeta.aggregateServices ? 0 : Number(serviceLabourCost) || 0;

    if (selectedServiceId) {
      const item = servicesCatalog.find((s) => s.id === selectedServiceId);
      if (!item) return;
      setServicesList((prev) => [
        ...prev,
        {
          description: item.name,
          category: item.category || '',
          cost: costVal,
        },
      ]);
      setSelectedServiceId('');
      setServiceLabourCost(0);
      return;
    }

    if (customServiceDesc.trim()) {
      try {
        const res = await axios.post('/api/services', {
          name: customServiceDesc.trim(),
          category: 'Workshop Service',
          basePrice: costVal,
        });
        if (!servicesCatalog.some((s) => s.id === res.data.id)) {
          setServicesCatalog((prev) => [...prev, res.data]);
        }
      } catch {
        // Proceed anyway
      }
      setServicesList((prev) => [
        ...prev,
        {
          description: customServiceDesc.trim(),
          category: 'Workshop Service',
          cost: costVal,
        },
      ]);
      setCustomServiceDesc('');
      setServiceLabourCost(0);
      return;
    }

    toast.warning('Please select or enter a service description');
  };

  const handleUpdateServiceCost = (idx: number, nextCost: number) => {
    setServicesList((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, cost: Math.max(0, nextCost) } : row))
    );
  };

  const handleRemoveService = (idx: number) => {
    setServicesList((prev) => prev.filter((_, i) => i !== idx));
  };

  const totals = calculatePricingTotals({
    pricingOption,
    services: servicesList,
    parts: partsList,
    aggregateServicesTotal,
    aggregatePartsTotal,
    aggregateCombinedTotal,
  });

  const handleSaveProforma = async (andPrint = false) => {
    if (!selectedCustomerId) {
      toast.warning('Please select a Customer (or choose New Customer)');
      return;
    }
    if (isNewCustomer && !newCustomerName.trim()) {
      toast.warning('Please enter Customer Name');
      return;
    }
    if (!selectedVehicleId && !isNewVehicle) {
      toast.warning('Please select a Vehicle (or choose New Vehicle)');
      return;
    }
    if (isNewVehicle && !newPlateNumber.trim()) {
      toast.warning('Please enter Plate Number');
      return;
    }

    const items = [
      ...servicesList.map((s) => ({
        itemType: 'REPAIR',
        description: s.description,
        category: s.category || '',
        unit: 'Pcs',
        quantity: 1,
        unitPrice: pricingMeta.aggregateServices ? 0 : s.cost,
        totalPrice: pricingMeta.aggregateServices ? 0 : s.cost,
      })),
      ...partsList.map((p) => ({
        partId: p.partId || null,
        itemType: 'REPLACE',
        description: p.partName,
        category: p.category || '',
        unit: 'Pcs',
        quantity: p.quantity,
        unitPrice: pricingMeta.aggregateParts ? 0 : p.unitPrice,
        totalPrice: pricingMeta.aggregateParts ? 0 : p.totalPrice,
      })),
    ];

    setSaving(true);
    try {
      const res = await axios.post('/api/proformas', {
        customerId: selectedCustomerId,
        vehicleId: selectedVehicleId || 'NEW',
        newCustomer: isNewCustomer
          ? {
              name: newCustomerName.trim(),
              phone: newCustomerPhone.trim() || 'N/A',
              customerType: 'INDIVIDUAL',
            }
          : undefined,
        newVehicle: isNewVehicle
          ? {
              plateNumber: newPlateNumber.trim().toUpperCase(),
              make: newVehicleMake || 'Toyota',
            }
          : undefined,
        proformaDate,
        deliveryDays: Number(deliveryDays) || 0,
        pricingOption,
        notes: note.trim(),
        items,
        aggregateServicesTotal,
        aggregatePartsTotal,
        aggregateCombinedTotal,
      });

      toast.success(`Proforma ${res.data.proformaNumber} saved successfully!`);
      if (andPrint) {
        router.push(`/proforma/${res.data.id}/print`);
      } else {
        router.push('/proforma/active');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save proforma');
    } finally {
      setSaving(false);
    }
  };

  const sectionCardStyle: React.CSSProperties = {
    backgroundColor: '#f1f3f5',
    border: '1px solid #d1d5db',
    borderRadius: '4px',
  };

  const sectionHeaderStyle: React.CSSProperties = {
    backgroundColor: '#ebedf0',
    borderBottom: '1px solid #d1d5db',
  };

  return (
    <>
      <Head>
        <title>New Proforma | Wise Digital Garage System</title>
      </Head>

      <div className="container-fluid p-0 d-flex flex-column gap-4">
        {/* Card 1: Proforma Information (Matching Screenshots 1, 4, 6) */}
        <div style={sectionCardStyle}>
          <button
            type="button"
            className="px-4 py-3 w-100 d-flex justify-content-between align-items-center text-start"
            style={{
              ...sectionHeaderStyle,
              border: 0,
              borderBottom: proformaInfoOpen ? '1px solid #d1d5db' : 'none',
              cursor: 'pointer',
            }}
            aria-expanded={proformaInfoOpen}
            onClick={() => setProformaInfoOpen((open) => !open)}
          >
            <span className="fw-semibold" style={{ color: '#0284c7' }}>
              Proforma Information
              {!proformaInfoOpen && (customerPreview || vehiclePreview) && (
                <small className="text-secondary fw-normal ms-2">
                  / {[customerPreview, vehiclePreview].filter(Boolean).join(' — ')}
                </small>
              )}
            </span>
            <i className={`bi bi-chevron-${proformaInfoOpen ? 'up' : 'down'} small text-secondary`}></i>
          </button>

          {proformaInfoOpen && <div className="p-4">
            <div className="row g-3 align-items-center">
              {/* Row 1: Customer dropdown | Customer Name */}
              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Customer
                  </label>
                  <div className="col-8">
                    <SearchableSelect
                      options={customerOptions}
                      value={selectedCustomerId}
                      onChange={handleCustomerChange}
                      placeholder="Select..."
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Customer Name
                  </label>
                  <div className="col-8">
                    {isNewCustomer ? (
                      <div className="d-flex gap-2">
                        <input
                          type="text"
                          className="form-control form-control-sm bg-white"
                          placeholder="Customer full name *"
                          value={newCustomerName}
                          onChange={(e) => setNewCustomerName(e.target.value)}
                        />
                        <input
                          type="text"
                          className="form-control form-control-sm bg-white"
                          placeholder="Phone"
                          style={{ maxWidth: '130px' }}
                          value={newCustomerPhone}
                          onChange={(e) => setNewCustomerPhone(e.target.value)}
                        />
                      </div>
                    ) : (
                      <div className="small fw-semibold text-dark px-1">
                        {selectedCustomerObj?.name || ''}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Row 2: Vehicle dropdown | Plate Number */}
              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Vehicle
                  </label>
                  <div className="col-8">
                    <SearchableSelect
                      options={vehicleOptions}
                      value={selectedVehicleId}
                      onChange={handleVehicleChange}
                      placeholder="Select..."
                      disabled={!selectedCustomerId && vehicles.length === 0}
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Plate Number
                  </label>
                  <div className="col-8">
                    {isNewVehicle ? (
                      <div className="d-flex gap-2">
                        <input
                          type="text"
                          className="form-control form-control-sm bg-white text-uppercase"
                          placeholder="Plate Number *"
                          value={newPlateNumber}
                          onChange={(e) => setNewPlateNumber(e.target.value)}
                        />
                        <select
                          className="form-select form-select-sm bg-white"
                          style={{ maxWidth: '130px' }}
                          value={newVehicleMake}
                          onChange={(e) => setNewVehicleMake(e.target.value)}
                        >
                          {VEHICLE_MAKES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="small fw-semibold text-dark px-1">
                        {selectedVehicleObj?.plateNumber || ''}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Row 3: Date | Delivery days */}
              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Date
                  </label>
                  <div className="col-8">
                    <input
                      type="date"
                      className="form-control form-control-sm bg-white"
                      value={proformaDate}
                      onChange={(e) => setProformaDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Delivery days
                  </label>
                  <div className="col-8">
                    <input
                      type="number"
                      min={0}
                      className="form-control form-control-sm bg-white"
                      value={deliveryDays}
                      onChange={(e) => setDeliveryDays(parseInt(e.target.value, 10) || 0)}
                    />
                  </div>
                </div>
              </div>

              {/* Row 4: Note */}
              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Note
                  </label>
                  <div className="col-8">
                    <input
                      type="text"
                      className="form-control form-control-sm bg-white"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>}
        </div>

        {/* Card 2: Services and Products (Matching Screenshots 2, 3, 5) */}
        <div style={sectionCardStyle}>
          <button
            type="button"
            className="px-4 py-3 w-100 d-flex justify-content-between align-items-center text-start"
            style={{
              ...sectionHeaderStyle,
              border: 0,
              borderBottom: servicesProductsOpen ? '1px solid #d1d5db' : 'none',
              cursor: 'pointer',
            }}
            aria-expanded={servicesProductsOpen}
            onClick={() => setServicesProductsOpen((open) => !open)}
          >
            <span className="fw-semibold" style={{ color: '#0284c7' }}>
              Services and Products
              {!servicesProductsOpen && (
                <small className="text-secondary fw-normal ms-2">
                  ({servicesList.length} {servicesList.length === 1 ? 'Service' : 'Services'}, {partsList.length}{' '}
                  {partsList.length === 1 ? 'Part' : 'Parts'})
                </small>
              )}
            </span>
            <i className={`bi bi-chevron-${servicesProductsOpen ? 'up' : 'down'} small text-secondary`}></i>
          </button>

          {servicesProductsOpen && <div className="p-4">
            {/* Pricing Options Dropdown (Screenshot 5 exact 5 options) */}
            <div className="row mb-4 align-items-center">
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

            {/* Services Table matching Screenshot 2 */}
            <div className="table-responsive" style={{ overflow: 'visible' }}>
              <table className="table table-borderless align-middle mb-3" style={{ fontSize: '0.86rem' }}>
                <thead>
                  <tr className="border-bottom text-dark fw-bold">
                    <th style={{ width: '50px' }}>No.</th>
                    <th style={{ width: '160px' }}>Category</th>
                    <th>Service</th>
                    <th style={{ width: '160px' }}>Labour Cost</th>
                    <th style={{ width: '160px' }}>Total Price</th>
                    <th style={{ width: '140px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {servicesList.map((srv, idx) => (
                    <tr key={`${srv.description}-${idx}`} className="border-bottom">
                      <td>{idx + 1}</td>
                      <td className="text-muted small">{srv.category || '-'}</td>
                      <td className="fw-medium text-dark">{srv.description}</td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          className="form-control form-control-sm bg-white"
                          disabled={pricingMeta.aggregateServices}
                          value={pricingMeta.aggregateServices ? 0 : srv.cost}
                          onChange={(e) =>
                            handleUpdateServiceCost(idx, parseFloat(e.target.value) || 0)
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          readOnly
                          className="form-control form-control-sm bg-light fw-semibold"
                          value={(pricingMeta.aggregateServices ? 0 : srv.cost || 0).toFixed(2)}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm px-2"
                          onClick={() => handleRemoveService(idx)}
                        >
                          Remove Service
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom Add Service Row matching Screenshot 2 */}
            <div className="row g-3 align-items-end mb-3">
              <div className="col-12 col-md-5">
                <label className="form-label small fw-bold text-dark mb-1">Service</label>
                <SearchableSelect
                  options={serviceOptions}
                  value={selectedServiceId}
                  onChange={handleSelectServiceOption}
                  placeholder="Select service..."
                  onCreateOption={(text) => {
                    setSelectedServiceId('');
                    setCustomServiceDesc(text);
                  }}
                />
                {customServiceDesc && (
                  <small className="text-primary d-block mt-1">
                    Custom: <strong>{customServiceDesc}</strong>
                  </small>
                )}
              </div>

              <div className="col-6 col-md-3">
                <label className="form-label small fw-bold text-dark mb-1">Labour Cost</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  className="form-control form-control-sm bg-white"
                  disabled={pricingMeta.aggregateServices}
                  value={pricingMeta.aggregateServices ? 0 : serviceLabourCost}
                  onChange={(e) => setServiceLabourCost(parseFloat(e.target.value) || 0)}
                />
              </div>

              <div className="col-6 col-md-2">
                <button
                  type="button"
                  className="btn btn-success btn-sm px-3 fw-semibold"
                  onClick={handleAddService}
                >
                  Add Service
                </button>
              </div>
            </div>

            {/* Aggregate / Total pricing inputs when applicable */}
            {(pricingMeta.aggregateServices || pricingMeta.aggregateParts) && (
              <div className="row g-3 mb-3 p-3 bg-white border rounded-1">
                {pricingMeta.singleTotal ? (
                  <div className="col-12 col-md-4">
                    <label className="form-label small fw-bold text-primary mb-1">
                      Total Amount for Services &amp; Parts (ETB)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      className="form-control form-control-sm"
                      value={aggregateCombinedTotal}
                      onChange={(e) => setAggregateCombinedTotal(parseFloat(e.target.value) || 0)}
                    />
                  </div>
                ) : (
                  <>
                    {pricingMeta.aggregateServices && (
                      <div className="col-12 col-md-4">
                        <label className="form-label small fw-bold text-primary mb-1">
                          Aggregate Services / Labour Total (ETB)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          className="form-control form-control-sm"
                          value={aggregateServicesTotal}
                          onChange={(e) =>
                            setAggregateServicesTotal(parseFloat(e.target.value) || 0)
                          }
                        />
                      </div>
                    )}
                    {pricingMeta.aggregateParts && (
                      <div className="col-12 col-md-4">
                        <label className="form-label small fw-bold text-primary mb-1">
                          Aggregate Parts Total (ETB)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          className="form-control form-control-sm"
                          value={aggregatePartsTotal}
                          onChange={(e) =>
                            setAggregatePartsTotal(parseFloat(e.target.value) || 0)
                          }
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Part Requisitions Trigger & Compact Calculation Summary (Images 2 & 3) */}
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
              <button
                type="button"
                className="btn btn-secondary btn-sm px-3"
                onClick={() => setShowPartsModal(true)}
              >
                Part Requisitions{partsList.length > 0 ? ` (${partsList.length})` : ''}
              </button>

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
            </div>

            {/* Save Proforma Actions matching Screenshot 2 */}
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-info text-white btn-sm px-3 fw-semibold"
                onClick={() => handleSaveProforma(false)}
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Proforma'}
              </button>
              <button
                type="button"
                className="btn btn-outline-primary btn-sm px-3 fw-semibold"
                onClick={() => handleSaveProforma(true)}
                disabled={saving}
              >
                <i className="bi bi-printer me-1"></i> Save &amp; Print
              </button>
            </div>
          </div>}
        </div>
      </div>

      {/* Part Requisition Modal matching Screenshot 3 */}
      <PartRequisitionModal
        show={showPartsModal}
        parts={partsList}
        onChange={setPartsList}
        onClose={() => setShowPartsModal(false)}
        hideLinePrices={pricingMeta.aggregateParts}
        enforceStockLimit={false}
      />
    </>
  );
}
