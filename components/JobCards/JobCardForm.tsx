import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import axios from 'axios';
import { useToast } from '@/context/ToastContext';
import {
  VEHICLE_MAKES,
  VEHICLE_MODELS_BY_MAKE,
  ALL_CONDITION_ITEMS,
} from '@/lib/vehicleAndConditions';
import ConditionsModal from './ConditionsModal';
import ServicesModal, { SelectedServiceItem } from './ServicesModal';

export interface JobCardFormProps {
  mode: 'create' | 'edit';
  initialModeTerminated?: boolean;
  existingCustomerId?: string;
  existingVehicleId?: string;
  existingJobCard?: any;
}

export const JobCardForm: React.FC<JobCardFormProps> = ({
  mode,
  initialModeTerminated = false,
  existingCustomerId,
  existingVehicleId,
  existingJobCard,
}) => {
  const router = useRouter();
  const { toast } = useToast();

  // Accordion collapse states (matching Images 2, 3, 4, and 10)
  const [customerOpen, setCustomerOpen] = useState(mode === 'create');
  const [vehicleOpen, setVehicleOpen] = useState(true);
  const [jobCardOpen, setJobCardOpen] = useState(true);

  // Customer fields (Image 2: exact 6 fields)
  const [customerId, setCustomerId] = useState(existingCustomerId || '');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [customerType, setCustomerType] = useState<'INDIVIDUAL' | 'COMPANY'>('INDIVIDUAL');
  const [tinNumber, setTinNumber] = useState('');
  const [withholds, setWithholds] = useState<'No' | 'Yes'>('No');
  const [governmentVoucher, setGovernmentVoucher] = useState<'No' | 'Yes'>('No');

  // Vehicle fields (Image 3 & 10)
  const [vehicleId, setVehicleId] = useState(existingVehicleId || '');
  const [customerVehicles, setCustomerVehicles] = useState<any[]>([]);
  const [skipPlateNumber, setSkipPlateNumber] = useState(false);
  const [plateNumber, setPlateNumber] = useState('');
  const [chassisNumber, setChassisNumber] = useState('');
  const [make, setMake] = useState('Toyota');
  const [customMake, setCustomMake] = useState('');
  const [model, setModel] = useState('');
  const [customModel, setCustomModel] = useState('');

  // Job Card fields (Image 4 & 10)
  const [skipCardNumber, setSkipCardNumber] = useState(false);
  const [cardNumber, setCardNumber] = useState('');
  const [odoMeter, setOdoMeter] = useState('');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));

  // Modals: Conditions & Services (Images 5, 6, 7)
  const [showConditionsModal, setShowConditionsModal] = useState(false);
  const [showServicesModal, setShowServicesModal] = useState(false);
  const [selectedConditions, setSelectedConditions] = useState<string[]>([...ALL_CONDITION_ITEMS]);
  const [selectedServices, setSelectedServices] = useState<SelectedServiceItem[]>([]);

  const [saving, setSaving] = useState(false);

  // Hydrate existing customer in create mode when navigated from Customer Search
  useEffect(() => {
    if (mode === 'create' && existingCustomerId) {
      axios
        .get(`/api/customers/${existingCustomerId}`)
        .then((res) => {
          const c = res.data;
          setCustomerId(c.id);
          setCustomerName(c.name || '');
          setPhone(c.phone || '');
          setCustomerType(c.customerType === 'COMPANY' ? 'COMPANY' : 'INDIVIDUAL');
          setTinNumber(c.tinNumber || '');
          setWithholds(c.withholds ? 'Yes' : 'No');
          setGovernmentVoucher(c.governmentVoucher ? 'Yes' : 'No');
          setCustomerVehicles(c.vehicles || []);

          const targetVeh =
            (existingVehicleId && c.vehicles?.find((v: any) => v.id === existingVehicleId)) ||
            c.vehicles?.[0];

          if (targetVeh) {
            hydrateVehicle(targetVeh);
          }
        })
        .catch(console.error);
    }
  }, [mode, existingCustomerId, existingVehicleId]);

  // Hydrate existing Job Card in edit mode (Image 10)
  useEffect(() => {
    if (mode === 'edit' && existingJobCard) {
      const c = existingJobCard.customer;
      const v = existingJobCard.vehicle;

      if (c) {
        setCustomerId(c.id);
        setCustomerName(c.name || '');
        setPhone(c.phone || '');
        setCustomerType(c.customerType === 'COMPANY' ? 'COMPANY' : 'INDIVIDUAL');
        setTinNumber(c.tinNumber || '');
        setWithholds(c.withholds ? 'Yes' : 'No');
        setGovernmentVoucher(c.governmentVoucher ? 'Yes' : 'No');
      }

      if (v) {
        hydrateVehicle(v);
      }

      setSkipCardNumber(Boolean(existingJobCard.skipCardNumber));
      setCardNumber(existingJobCard.skipCardNumber ? '' : existingJobCard.cardNumber || '');
      setOdoMeter(existingJobCard.odoMeter !== undefined ? String(existingJobCard.odoMeter) : '');
      if (existingJobCard.entryDate) {
        setEntryDate(new Date(existingJobCard.entryDate).toISOString().slice(0, 10));
      }

      if (existingJobCard.conditions) {
        try {
          const parsed = JSON.parse(existingJobCard.conditions);
          if (Array.isArray(parsed)) {
            setSelectedConditions(parsed);
          }
        } catch {
          // Leave default if malformed
        }
      }

      if (Array.isArray(existingJobCard.services)) {
        setSelectedServices(
          existingJobCard.services.map((s: any) => ({
            description: s.description,
            category: s.category || 'Workshop Service',
            cost: s.cost || 0,
          }))
        );
      }
    }
  }, [mode, existingJobCard]);

  const hydrateVehicle = (v: any) => {
    setVehicleId(v.id || '');
    setSkipPlateNumber(Boolean(v.skipPlateNumber));
    setPlateNumber(v.plateNumber || '');
    setChassisNumber(v.chassisNumber || '');

    const rawMake = v.make || 'Toyota';
    if (VEHICLE_MAKES.includes(rawMake) && rawMake !== 'Other') {
      setMake(rawMake);
      setCustomMake('');
      const availableModels = VEHICLE_MODELS_BY_MAKE[rawMake] || [];
      if (!v.model || availableModels.includes(v.model)) {
        setModel(v.model || '');
        setCustomModel('');
      } else {
        setModel('Other');
        setCustomModel(v.model);
      }
    } else {
      setMake('Other');
      setCustomMake(rawMake === 'Other' ? '' : rawMake);
      setModel('Other');
      setCustomModel(v.model || '');
    }
  };

  const resetFormForNext = () => {
    setCustomerId('');
    setCustomerName('');
    setPhone('');
    setCustomerType('INDIVIDUAL');
    setTinNumber('');
    setWithholds('No');
    setGovernmentVoucher('No');

    setVehicleId('');
    setCustomerVehicles([]);
    setSkipPlateNumber(false);
    setPlateNumber('');
    setChassisNumber('');
    setMake('Toyota');
    setCustomMake('');
    setModel('');
    setCustomModel('');

    setSkipCardNumber(false);
    setCardNumber('');
    setOdoMeter('');
    setEntryDate(new Date().toISOString().slice(0, 10));
    setSelectedConditions([...ALL_CONDITION_ITEMS]);
    setSelectedServices([]);

    setCustomerOpen(true);
    setVehicleOpen(true);
    setJobCardOpen(true);
  };

  const availableModels = make !== 'Other' ? VEHICLE_MODELS_BY_MAKE[make] || [] : [];

  const resolveFinalMakeAndModel = () => {
    const finalMake = make === 'Other' ? customMake.trim() || 'Other' : make;
    const finalModel = make === 'Other' || model === 'Other' ? customModel.trim() : model;
    return { finalMake, finalModel };
  };

  const handleSubmit = async (andClear = false) => {
    if (!customerName.trim() || !phone.trim()) {
      setCustomerOpen(true);
      toast.warning('Customer Name and Phone Number are required');
      return;
    }

    if (!skipPlateNumber && !plateNumber.trim()) {
      setVehicleOpen(true);
      toast.warning('Please enter Plate Number or check Skip Plate Number');
      return;
    }

    const { finalMake, finalModel } = resolveFinalMakeAndModel();
    setSaving(true);

    const customerPayload = {
      name: customerName.trim(),
      phone: phone.trim(),
      customerType,
      tinNumber: tinNumber.trim() || null,
      withholds: withholds === 'Yes',
      governmentVoucher: governmentVoucher === 'Yes',
    };

    const vehiclePayload = {
      skipPlateNumber,
      plateNumber: skipPlateNumber ? null : plateNumber.trim().toUpperCase(),
      chassisNumber: chassisNumber.trim(),
      make: finalMake,
      model: finalModel,
    };

    try {
      if (mode === 'edit' && existingJobCard?.id) {
        await axios.put(`/api/job-cards/${existingJobCard.id}`, {
          customer: customerPayload,
          vehicle: vehiclePayload,
          skipCardNumber,
          cardNumber: skipCardNumber ? undefined : cardNumber.trim() || undefined,
          odoMeter: parseInt(odoMeter, 10) || 0,
          entryDate,
          conditions: selectedConditions,
          services: selectedServices,
        });

        toast.success('Job Card updated successfully');
        router.push(
          existingJobCard.status === 'TERMINATED' ? '/job-cards/terminated' : '/job-cards'
        );
        return;
      }

      // Create mode: if existing customer/vehicle selected, keep their edits synced cleanly
      if (customerId) {
        await axios.put(`/api/customers/${customerId}`, customerPayload);
      }
      if (vehicleId) {
        await axios.put(`/api/vehicles/${vehicleId}`, vehiclePayload);
      }

      const res = await axios.post('/api/job-cards', {
        customerId: customerId || undefined,
        vehicleId: vehicleId || undefined,
        customer: customerPayload,
        vehicle: vehiclePayload,
        skipCardNumber,
        cardNumber: skipCardNumber ? undefined : cardNumber.trim() || undefined,
        odoMeter: parseInt(odoMeter, 10) || 0,
        entryDate,
        conditions: selectedConditions,
        services: selectedServices,
        status: initialModeTerminated ? 'TERMINATED' : 'ACTIVE',
      });

      toast.success(
        `Job Card ${res.data.skipCardNumber ? '(No Card #)' : res.data.cardNumber} saved successfully`
      );

      if (andClear) {
        resetFormForNext();
      } else {
        router.push(initialModeTerminated ? '/job-cards/terminated' : '/job-cards');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save Job Card');
    } finally {
      setSaving(false);
    }
  };

  const sectionCardStyle: React.CSSProperties = {
    backgroundColor: '#f1f3f5',
    border: '1px solid #d1d5db',
    borderRadius: '4px',
  };

  const accordionHeaderStyle: React.CSSProperties = {
    cursor: 'pointer',
    backgroundColor: '#ebedf0',
    borderBottom: '1px solid #d1d5db',
    userSelect: 'none',
  };

  return (
    <div className="d-flex flex-column gap-3">
      {/* 1. CUSTOMER INFORMATION ACCORDION */}
      <div style={sectionCardStyle}>
        <div
          className="px-4 py-3 d-flex justify-content-between align-items-center"
          style={{
            ...accordionHeaderStyle,
            borderBottom: customerOpen ? '1px solid #d1d5db' : 'none',
          }}
          onClick={() => setCustomerOpen(!customerOpen)}
        >
          <span
            className="fw-semibold"
            style={{ color: '#0284c7', textDecoration: customerOpen ? 'none' : 'underline' }}
          >
            Customer Information{customerName.trim() ? ` / ${customerName.trim()}` : ''}
          </span>
          <i className={`bi bi-chevron-${customerOpen ? 'up' : 'down'} text-secondary small`}></i>
        </div>

        {customerOpen && (
          <div className="p-4">
            <div className="row g-3 align-items-center">
              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Customer Name
                  </label>
                  <div className="col-8">
                    <input
                      type="text"
                      className="form-control form-control-sm bg-white"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Phone Number
                  </label>
                  <div className="col-8">
                    <input
                      type="text"
                      className="form-control form-control-sm bg-white"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Customer Type
                  </label>
                  <div className="col-8">
                    <select
                      className="form-select form-select-sm bg-white"
                      value={customerType}
                      onChange={(e) => setCustomerType(e.target.value as 'INDIVIDUAL' | 'COMPANY')}
                    >
                      <option value="INDIVIDUAL">Individual</option>
                      <option value="COMPANY">Company</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Tin Number
                  </label>
                  <div className="col-8">
                    <input
                      type="text"
                      className="form-control form-control-sm bg-white"
                      value={tinNumber}
                      onChange={(e) => setTinNumber(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Withholds
                  </label>
                  <div className="col-8">
                    <select
                      className="form-select form-select-sm bg-white"
                      value={withholds}
                      onChange={(e) => setWithholds(e.target.value as 'No' | 'Yes')}
                    >
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Government Voucher
                  </label>
                  <div className="col-8">
                    <select
                      className="form-select form-select-sm bg-white"
                      value={governmentVoucher}
                      onChange={(e) => setGovernmentVoucher(e.target.value as 'No' | 'Yes')}
                    >
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. VEHICLE INFORMATION ACCORDION */}
      <div style={sectionCardStyle}>
        <div
          className="px-4 py-3 d-flex justify-content-between align-items-center"
          style={{
            ...accordionHeaderStyle,
            borderBottom: vehicleOpen ? '1px solid #d1d5db' : 'none',
          }}
          onClick={() => setVehicleOpen(!vehicleOpen)}
        >
          <span
            className="fw-semibold"
            style={{ color: '#0284c7', textDecoration: vehicleOpen ? 'none' : 'underline' }}
          >
            Vehicle Information{!skipPlateNumber && plateNumber.trim() ? ` / ${plateNumber.trim().toUpperCase()}` : ''}
          </span>
          <div className="d-flex align-items-center gap-3">
            {mode === 'create' && customerVehicles.length > 1 && (
              <select
                className="form-select form-select-sm bg-white"
                style={{ width: 'auto' }}
                value={vehicleId}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const chosen = customerVehicles.find((v) => v.id === e.target.value);
                  if (chosen) {
                    hydrateVehicle(chosen);
                  } else {
                    setVehicleId('');
                    setSkipPlateNumber(false);
                    setPlateNumber('');
                    setChassisNumber('');
                    setMake('Toyota');
                    setModel('');
                  }
                }}
              >
                {customerVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plateNumber || 'Skipped Plate'} ({v.make})
                  </option>
                ))}
                <option value="">+ Add Another Vehicle</option>
              </select>
            )}
            <i className={`bi bi-chevron-${vehicleOpen ? 'up' : 'down'} text-secondary small`}></i>
          </div>
        </div>

        {vehicleOpen && (
          <div className="p-4">
            <div className="row g-3 align-items-center">
              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label
                    className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold"
                    htmlFor="skipPlateCheck"
                  >
                    Skip Plate Number
                  </label>
                  <div className="col-8">
                    <input
                      id="skipPlateCheck"
                      type="checkbox"
                      className="form-check-input"
                      checked={skipPlateNumber}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSkipPlateNumber(checked);
                        if (checked) setPlateNumber('');
                      }}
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
                    <input
                      type="text"
                      className="form-control form-control-sm bg-white text-uppercase"
                      value={plateNumber}
                      disabled={skipPlateNumber}
                      onChange={(e) => setPlateNumber(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Chassis Number
                  </label>
                  <div className="col-8">
                    <input
                      type="text"
                      className="form-control form-control-sm bg-white text-uppercase"
                      value={chassisNumber}
                      onChange={(e) => setChassisNumber(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 d-none d-md-block"></div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Make
                  </label>
                  <div className="col-8">
                    <select
                      className="form-select form-select-sm bg-white"
                      value={make}
                      onChange={(e) => {
                        setMake(e.target.value);
                        setModel('');
                        setCustomModel('');
                      }}
                    >
                      <option value="">Select Make...</option>
                      {VEHICLE_MAKES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    {make === 'Other' && (
                      <input
                        type="text"
                        className="form-control form-control-sm bg-white mt-2"
                        placeholder="Enter custom make..."
                        value={customMake}
                        onChange={(e) => setCustomMake(e.target.value)}
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                    Model
                  </label>
                  <div className="col-8">
                    {make !== 'Other' ? (
                      <>
                        <select
                          className="form-select form-select-sm bg-white"
                          value={model}
                          onChange={(e) => {
                            setModel(e.target.value);
                            if (e.target.value !== 'Other') setCustomModel('');
                          }}
                        >
                          <option value="">Select Model...</option>
                          {availableModels.map((mod) => (
                            <option key={mod} value={mod}>
                              {mod}
                            </option>
                          ))}
                          <option value="Other">Other</option>
                        </select>
                        {model === 'Other' && (
                          <input
                            type="text"
                            className="form-control form-control-sm bg-white mt-2"
                            placeholder="Enter custom model..."
                            value={customModel}
                            onChange={(e) => setCustomModel(e.target.value)}
                          />
                        )}
                      </>
                    ) : (
                      <input
                        type="text"
                        className="form-control form-control-sm bg-white"
                        placeholder="Enter model..."
                        value={customModel}
                        onChange={(e) => setCustomModel(e.target.value)}
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. JOB CARD INFORMATION ACCORDION */}
      <div style={sectionCardStyle}>
        <div
          className="px-4 py-3 d-flex justify-content-between align-items-center"
          style={{
            ...accordionHeaderStyle,
            borderBottom: jobCardOpen ? '1px solid #d1d5db' : 'none',
          }}
          onClick={() => setJobCardOpen(!jobCardOpen)}
        >
          <span className="fw-semibold text-dark">Job Card Information</span>
          <i className={`bi bi-chevron-${jobCardOpen ? 'up' : 'down'} text-secondary small`}></i>
        </div>

        {jobCardOpen && (
          <div className="p-4">
            <div className="row g-3 align-items-center mb-4">
              <div className="col-12 col-md-6">
                <div className="row align-items-center">
                  <label
                    className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold"
                    htmlFor="skipCardCheck"
                  >
                    Skip Card Number
                  </label>
                  <div className="col-8">
                    <input
                      id="skipCardCheck"
                      type="checkbox"
                      className="form-check-input"
                      checked={skipCardNumber}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSkipCardNumber(checked);
                        if (checked) setCardNumber('');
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
                      placeholder={skipCardNumber ? 'Skipped' : 'Auto if empty (e.g. 28359)'}
                      value={cardNumber}
                      disabled={skipCardNumber}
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
                      onChange={(e) => setEntryDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Conditions & Services Modal Triggers (Image 4) */}
            <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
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
                Services{selectedServices.length > 0 ? ` (${selectedServices.length})` : ''}
              </button>
            </div>

            {/* Compact preview of chosen services if any */}
            {selectedServices.length > 0 && (
              <div className="mb-3 p-2 bg-white border rounded small">
                <strong className="text-secondary d-block mb-1">Selected Services:</strong>
                <div className="d-flex flex-wrap gap-1">
                  {selectedServices.map((s) => (
                    <span key={s.description} className="badge bg-light text-dark border">
                      {s.description}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Save Buttons matching Image 4 */}
            <div className="d-flex flex-wrap gap-2 mt-2">
              {mode === 'create' ? (
                <>
                  <button
                    type="button"
                    className="btn btn-info text-white btn-sm px-3 fw-semibold"
                    onClick={() => handleSubmit(false)}
                    disabled={saving}
                  >
                    {saving ? 'Saving...' : 'Save Card'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-info text-white btn-sm px-3 fw-semibold"
                    onClick={() => handleSubmit(true)}
                    disabled={saving}
                  >
                    {saving ? 'Saving...' : 'Save And Clear'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-info text-white btn-sm px-4 fw-semibold"
                    onClick={() => handleSubmit(false)}
                    disabled={saving}
                  >
                    {saving ? 'Updating...' : 'Update Card'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm px-3"
                    onClick={() => router.back()}
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <ConditionsModal
        show={showConditionsModal}
        selectedConditions={selectedConditions}
        onChange={setSelectedConditions}
        onClose={() => setShowConditionsModal(false)}
      />

      <ServicesModal
        show={showServicesModal}
        selectedServices={selectedServices}
        onChange={setSelectedServices}
        onClose={() => setShowServicesModal(false)}
      />
    </div>
  );
};

export default JobCardForm;
