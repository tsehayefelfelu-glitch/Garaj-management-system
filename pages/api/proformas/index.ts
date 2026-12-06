import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';
import { getNextProformaNumber } from '@/lib/sequence';
import { calculatePricingTotals } from '@/lib/pricingOptions';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    const { status, search } = req.query;

    try {
      const searchStr = typeof search === 'string' ? search.trim() : '';
      const proformas = await prisma.proforma.findMany({
        where: {
          status: status && status !== 'ALL' ? String(status).toUpperCase() : undefined,
          OR: searchStr
            ? [
                { proformaNumber: { contains: searchStr, mode: 'insensitive' } },
                { customer: { name: { contains: searchStr, mode: 'insensitive' } } },
                { vehicle: { plateNumber: { contains: searchStr, mode: 'insensitive' } } },
                { insuranceCompany: { contains: searchStr, mode: 'insensitive' } },
                { claimNumber: { contains: searchStr, mode: 'insensitive' } },
              ]
            : undefined,
        },
        include: {
          customer: true,
          vehicle: true,
          items: true,
          jobCards: {
            select: { id: true, cardNumber: true, status: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return res.status(200).json(proformas);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'POST') {
    const user = getUserFromRequest(req);
    const {
      customerId,
      vehicleId,
      newCustomer,
      newVehicle,
      insuranceCompany,
      claimNumber,
      surveyorName,
      proformaDate,
      deliveryDays,
      pricingOption,
      validUntil,
      notes,
      items,
      aggregateServicesTotal,
      aggregatePartsTotal,
      aggregateCombinedTotal,
      fuelLubricants,
    } = req.body;

    try {
      let finalCustomerId = customerId && customerId !== 'NEW' ? String(customerId) : '';
      let finalVehicleId = vehicleId && vehicleId !== 'NEW' ? String(vehicleId) : '';

      // Create inline customer when "New Customer" selected
      if (!finalCustomerId) {
        if (!newCustomer?.name?.trim()) {
          return res.status(400).json({ error: 'Customer Name is required' });
        }
        const createdCustomer = await prisma.customer.create({
          data: {
            customerType: newCustomer.customerType || 'INDIVIDUAL',
            name: String(newCustomer.name).trim(),
            phone: newCustomer.phone?.trim() || 'N/A',
            tinNumber: newCustomer.tinNumber?.trim() || null,
          },
        });
        finalCustomerId = createdCustomer.id;
      }

      // Create inline vehicle when "New Vehicle" selected or new customer added
      if (!finalVehicleId) {
        const plateRaw = newVehicle?.plateNumber ? String(newVehicle.plateNumber).toUpperCase().trim() : '';
        if (!plateRaw && !newVehicle?.skipPlateNumber) {
          return res.status(400).json({ error: 'Vehicle / Plate Number is required' });
        }
        const createdVehicle = await prisma.vehicle.create({
          data: {
            customerId: finalCustomerId,
            plateNumber: newVehicle?.skipPlateNumber ? null : plateRaw,
            skipPlateNumber: Boolean(newVehicle?.skipPlateNumber),
            make: newVehicle?.make || 'Toyota',
            model: newVehicle?.model || '',
            chassisNumber: newVehicle?.chassisNumber || '',
          },
        });
        finalVehicleId = createdVehicle.id;
      }

      const proformaNumber = await getNextProformaNumber();

      const itemsList = Array.isArray(items) ? items : [];
      const itemsToCreate = itemsList.map((it: any) => {
        const qty = parseInt(it.quantity, 10) || 1;
        const unitPrice = parseFloat(it.unitPrice) || 0;
        const totalPrice = it.totalPrice !== undefined ? parseFloat(it.totalPrice) || 0 : qty * unitPrice;

        return {
          partId: it.partId || null,
          itemType: it.itemType || 'REPAIR',
          description: it.description,
          category: it.category || '',
          unit: it.unit || 'Pcs',
          quantity: qty,
          unitPrice,
          totalPrice,
        };
      });

      const repairLines = itemsToCreate.filter((i) => i.itemType === 'REPAIR');
      const replaceLines = itemsToCreate.filter((i) => i.itemType === 'REPLACE');

      const totals = calculatePricingTotals({
        pricingOption: pricingOption || 'SEPARATE',
        services: repairLines.map((r) => ({ cost: r.totalPrice })),
        parts: replaceLines.map((p) => ({
          quantity: p.quantity,
          unitPrice: p.unitPrice,
          totalPrice: p.totalPrice,
        })),
        aggregateServicesTotal,
        aggregatePartsTotal,
        aggregateCombinedTotal,
        fuelLubricants,
      });

      const parsedDate = proformaDate ? new Date(proformaDate) : new Date();

      const proforma = await prisma.proforma.create({
        data: {
          proformaNumber,
          customerId: finalCustomerId,
          vehicleId: finalVehicleId,
          insuranceCompany: insuranceCompany || '',
          claimNumber: claimNumber || '',
          surveyorName: surveyorName || '',
          status: 'ACTIVE',
          proformaDate: isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
          deliveryDays: parseInt(deliveryDays, 10) || 0,
          pricingOption: pricingOption || 'SEPARATE',
          validUntil: validUntil ? new Date(validUntil) : null,
          labourSubtotal: totals.labourSubtotal,
          partsSubtotal: totals.partsSubtotal,
          subTotal: totals.subTotal,
          vatAmount: totals.vatAmount,
          fuelLubricants: parseFloat(fuelLubricants) || 0,
          grandTotal: totals.grandTotal,
          notes: notes || '',
          items: {
            create: itemsToCreate,
          },
        },
        include: {
          customer: true,
          vehicle: true,
          items: true,
        },
      });

      await prisma.auditLog.create({
        data: {
          username: user?.username || 'system',
          action: 'CREATE',
          entity: 'PROFORMA',
          entityId: proforma.id,
          details: `Created Proforma ${proforma.proformaNumber} for ${proforma.customer.name}`,
        },
      });

      return res.status(201).json(proforma);
    } catch (error: any) {
      console.error('Create proforma error:', error);
      if (error.code === 'P2002') {
        return res.status(400).json({ error: 'A vehicle with that Plate Number already exists.' });
      }
      return res.status(500).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
