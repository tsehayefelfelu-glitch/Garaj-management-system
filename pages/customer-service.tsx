import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import axios from 'axios';
import { useToast, confirmModal } from '@/context/ToastContext';

export default function CustomerServicePage() {
  const { toast } = useToast();
  const router = useRouter();

  // Search Inputs (Image 1)
  const [searchName, setSearchName] = useState('');
  const [searchPhone, setSearchPhone] = useState('');
  const [searchTin, setSearchTin] = useState('');
  const [searchPlate, setSearchPlate] = useState('');
  const [customers, setCustomers] = useState<any[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  // Quick Edit Customer Modal State
  const [editingCustomer, setEditingCustomer] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setHasSearched(true);

    try {
      const res = await axios.get('/api/customers', {
        params: {
          name: searchName.trim() || undefined,
          phone: searchPhone.trim() || undefined,
          tin: searchTin.trim() || undefined,
          plate: searchPlate.trim() || undefined,
        },
      });
      setCustomers(res.data || []);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to search customers');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSearchName('');
    setSearchPhone('');
    setSearchTin('');
    setSearchPlate('');
    setCustomers([]);
    setHasSearched(false);
  };

  const handleUpdateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    setSaving(true);

    try {
      await axios.put(`/api/customers/${editingCustomer.id}`, {
        customerType: editingCustomer.customerType,
        name: editingCustomer.name,
        phone: editingCustomer.phone,
        tinNumber: editingCustomer.tinNumber,
        withholds: Boolean(editingCustomer.withholds),
        governmentVoucher: Boolean(editingCustomer.governmentVoucher),
      });

      toast.success('Customer updated successfully');
      setEditingCustomer(null);
      handleSearch();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update customer');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCustomer = async (cId: string, cName: string) => {
    const ok = await confirmModal(
      `Are you sure you want to delete customer "${cName}"?`,
      'Delete Customer',
      'error',
      'Yes, Delete Customer',
      'Cancel'
    );
    if (!ok) return;

    try {
      await axios.delete(`/api/customers/${cId}`);
      toast.success('Customer deleted successfully');
      handleSearch();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete customer');
    }
  };

  return (
    <>
      <Head>
        <title>Customer Service | Wise Digital Garage System</title>
      </Head>

      <div className="container-fluid p-0">
        {/* Card 1: Customer Search and Add Form (Exact match to Image 1) */}
        <div className="border rounded-1 mb-4" style={{ backgroundColor: '#f1f3f5', borderColor: '#d1d5db' }}>
          <div
            className="px-4 py-3 d-flex justify-content-between align-items-center flex-wrap gap-2"
            style={{ backgroundColor: '#ebedf0', borderBottom: '1px solid #d1d5db' }}
          >
            <h6 className="fw-bold mb-0 text-dark">Customer Search and Add Form</h6>
            <div className="d-flex gap-2 flex-wrap">
              <button
                type="button"
                className="btn btn-primary btn-sm px-3 fw-semibold"
                onClick={() => router.push('/job-cards/new')}
              >
                New Customer / Job Card
              </button>
              <button
                type="button"
                className="btn btn-success btn-sm px-3 fw-semibold"
                onClick={() => router.push('/job-cards/new?mode=terminated')}
              >
                New Customer / Terminated Job Card
              </button>
            </div>
          </div>

          <div className="p-4">
            <form onSubmit={handleSearch}>
              <div className="row g-3 align-items-center">
                <div className="col-12 col-md-6">
                  <div className="row align-items-center">
                    <label className="col-4 col-form-label col-form-label-sm text-secondary fw-semibold">
                      Customer name
                    </label>
                    <div className="col-8">
                      <input
                        type="text"
                        className="form-control form-control-sm bg-white"
                        value={searchName}
                        onChange={(e) => setSearchName(e.target.value)}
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
                        value={searchPhone}
                        onChange={(e) => setSearchPhone(e.target.value)}
                      />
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
                        value={searchTin}
                        onChange={(e) => setSearchTin(e.target.value)}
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
                        className="form-control form-control-sm bg-white"
                        value={searchPlate}
                        onChange={(e) => setSearchPlate(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="d-flex gap-2 mt-4">
                <button type="submit" className="btn btn-info text-white btn-sm px-3 fw-semibold d-flex align-items-center gap-1">
                  <i className="bi bi-search"></i>
                  <span>Search</span>
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm px-3 fw-semibold d-flex align-items-center gap-1"
                  onClick={handleReset}
                >
                  <i className="bi bi-trash"></i>
                  <span>Reset</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Card 2: Customers Table (Exact match to Image 1) */}
        <div className="border rounded-1" style={{ backgroundColor: '#f1f3f5', borderColor: '#d1d5db' }}>
          <div className="px-4 py-3" style={{ backgroundColor: '#ebedf0', borderBottom: '1px solid #d1d5db' }}>
            <h6 className="fw-semibold mb-0 text-secondary">Customers</h6>
          </div>

          <div className="p-3 bg-white">
            <div className="table-responsive">
              <table className="table table-bordered table-hover align-middle mb-0" style={{ fontSize: '0.88rem' }}>
                <thead style={{ backgroundColor: '#f1f3f5' }}>
                  <tr>
                    <th className="fw-bold text-dark">Name</th>
                    <th className="fw-bold text-dark">Phone</th>
                    <th className="fw-bold text-dark">Plate Number</th>
                    <th className="fw-bold text-dark">Make</th>
                    <th className="fw-bold text-dark text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="text-center py-3 text-muted">
                        <div className="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
                        Searching...
                      </td>
                    </tr>
                  ) : !hasSearched || customers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-3 text-muted">
                        No matching customer found. Please, add new customer
                      </td>
                    </tr>
                  ) : (
                    customers.map((c) => {
                      const primaryVehicle = c.vehicles?.[0];
                      return (
                        <tr key={c.id}>
                          <td className="fw-semibold text-dark">{c.name}</td>
                          <td>{c.phone}</td>
                          <td>
                            {primaryVehicle
                              ? primaryVehicle.plateNumber || 'Skipped'
                              : '-'}
                          </td>
                          <td>{primaryVehicle ? primaryVehicle.make : '-'}</td>
                          <td className="text-end">
                            <div className="btn-group btn-group-sm">
                              <Link
                                href={`/job-cards/new?customerId=${c.id}&vehicleId=${primaryVehicle?.id || ''}`}
                                className="btn btn-primary"
                                title="New Job Card"
                              >
                                New Job Card
                              </Link>
                              <button
                                type="button"
                                className="btn btn-warning text-white"
                                onClick={() => setEditingCustomer(c)}
                                title="Edit Customer"
                              >
                                <i className="bi bi-pencil"></i>
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger"
                                onClick={() => handleDeleteCustomer(c.id, c.name)}
                                title="Delete Customer"
                              >
                                <i className="bi bi-trash"></i>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-secondary text-white py-3">
                <h6 className="modal-title fw-bold">
                  <i className="bi bi-pencil-square me-2"></i> Edit Customer
                </h6>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setEditingCustomer(null)}
                ></button>
              </div>

              <form onSubmit={handleUpdateCustomer}>
                <div className="modal-body p-4">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Customer Name *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={editingCustomer.name}
                      onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Phone Number *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={editingCustomer.phone}
                      onChange={(e) => setEditingCustomer({ ...editingCustomer, phone: e.target.value })}
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Customer Type</label>
                    <select
                      className="form-select form-select-sm"
                      value={editingCustomer.customerType === 'COMPANY' ? 'COMPANY' : 'INDIVIDUAL'}
                      onChange={(e) =>
                        setEditingCustomer({ ...editingCustomer, customerType: e.target.value })
                      }
                    >
                      <option value="INDIVIDUAL">Individual</option>
                      <option value="COMPANY">Company</option>
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">TIN Number</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={editingCustomer.tinNumber || ''}
                      onChange={(e) =>
                        setEditingCustomer({ ...editingCustomer, tinNumber: e.target.value })
                      }
                    />
                  </div>

                  <div className="row g-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Withholds</label>
                      <select
                        className="form-select form-select-sm"
                        value={editingCustomer.withholds ? 'Yes' : 'No'}
                        onChange={(e) =>
                          setEditingCustomer({
                            ...editingCustomer,
                            withholds: e.target.value === 'Yes',
                          })
                        }
                      >
                        <option value="No">No</option>
                        <option value="Yes">Yes</option>
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Government Voucher</label>
                      <select
                        className="form-select form-select-sm"
                        value={editingCustomer.governmentVoucher ? 'Yes' : 'No'}
                        onChange={(e) =>
                          setEditingCustomer({
                            ...editingCustomer,
                            governmentVoucher: e.target.value === 'Yes',
                          })
                        }
                      >
                        <option value="No">No</option>
                        <option value="Yes">Yes</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="modal-footer bg-light">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setEditingCustomer(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm px-4" disabled={saving}>
                    {saving ? 'Updating...' : 'Update Customer'}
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
