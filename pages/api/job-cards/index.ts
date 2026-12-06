import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';
import { getNextJobCardNumber } from '@/lib/sequence';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    const { status, search, customerId, vehicleId, excludeId } = req.query;

    const user = getUserFromRequest(req);
    if (user?.role === 'STOREKEEPER') {
      return res.status(403).json({ error: 'Access denied: Storekeepers only have access to Inventory/Store' });
    }

    try {
      const whereClause: any = {
        status: status && status !== 'ALL' ? String(status).toUpperCase() : undefined,
        customerId: customerId ? String(customerId) : undefined,
        vehicleId: vehicleId ? String(vehicleId) : undefined,
        id: excludeId ? { not: String(excludeId) } : undefined,
      };

      if (user?.role === 'MECHANIC') {
        whereClause.mechanicId = user.id;
      }

      if (search) {
        const searchStr = String(search);
        whereClause.OR = [
          { cardNumber: { contains: searchStr, mode: 'insensitive' } },
          { customer: { name: { contains: searchStr, mode: 'insensitive' } } },
          { vehicle: { plateNumber: { contains: searchStr, mode: 'insensitive' } } },
        ];
      }

      const jobCards = await prisma.jobCard.findMany({
        where: whereClause,
        include: {
          customer: true,
          vehicle: true,
          mechanic: true,
          services: true,
          parts: true,
          invoices: true,
        },
        orderBy: { entryDate: 'desc' },
      });

      return res.status(200).json(jobCards);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'POST') {
    const user = getUserFromRequest(req);
    const {
      customerId,
      vehicleId,
      customer: inlineCustomer,
      vehicle: inlineVehicle,
      mechanicId,
      cardNumber: requestedCardNumber,
      entryDate,
      odoMeter,
      fuelLevel,
      conditions,
      conditionNotes,
      pricingOption,
      services,
      parts,
      skipCardNumber,
      proformaId,
      status: requestedStatus,
    } = req.body;

    try {
      // Resolve or create Customer & Vehicle cleanly
      let finalCustomerId = customerId;
      let finalVehicleId = vehicleId;

      if (!finalCustomerId) {
        if (!inlineCustomer?.name?.trim() || !inlineCustomer?.phone?.trim()) {
          return res.status(400).json({ error: 'Customer Name and Phone Number are required' });
        }

        const createdCustomer = await prisma.customer.create({
          data: {
            customerType: inlineCustomer.customerType || 'INDIVIDUAL',
            name: String(inlineCustomer.name).trim(),
            phone: String(inlineCustomer.phone).trim(),
            tinNumber: inlineCustomer.tinNumber ? String(inlineCustomer.tinNumber).trim() : null,
            withholds: Boolean(inlineCustomer.withholds),
            governmentVoucher: Boolean(inlineCustomer.governmentVoucher),
          },
        });
        finalCustomerId = createdCustomer.id;
      }

      if (!finalVehicleId) {
        const skipPlate = Boolean(inlineVehicle?.skipPlateNumber);
        const rawPlate = inlineVehicle?.plateNumber ? String(inlineVehicle.plateNumber).toUpperCase().trim() : '';

        if (!skipPlate && !rawPlate) {
          return res.status(400).json({ error: 'Plate Number is required (or check Skip Plate Number)' });
        }

        const createdVehicle = await prisma.vehicle.create({
          data: {
            customerId: finalCustomerId,
            plateNumber: skipPlate ? null : rawPlate,
            skipPlateNumber: skipPlate,
            chassisNumber: inlineVehicle?.chassisNumber ? String(inlineVehicle.chassisNumber).trim() : '',
            make: inlineVehicle?.make || 'Toyota',
            model: inlineVehicle?.model || '',
          },
        });
        finalVehicleId = createdVehicle.id;
      }

      // Resolve Card Number
      const isSkippedCard = Boolean(skipCardNumber);
      let finalCardNumber = '';
      if (isSkippedCard) {
        finalCardNumber = `SKIP-${Date.now().toString().slice(-6)}`;
      } else if (requestedCardNumber && String(requestedCardNumber).trim()) {
        finalCardNumber = String(requestedCardNumber).trim();
      } else {
        finalCardNumber = await getNextJobCardNumber();
      }

      // Calculate service labour subtotal
      let labourSubtotal = 0;
      if (Array.isArray(services)) {
        labourSubtotal = services.reduce((acc: number, s: any) => acc + (parseFloat(s.cost) || 0), 0);
      }

      // Calculate parts subtotal & prepare inventory deduction
      let partsSubtotal = 0;
      const partsToCreate: any[] = [];

      if (Array.isArray(parts)) {
        for (const p of parts) {
          const qty = parseInt(p.quantity, 10) || 1;
          const unitPrice = parseFloat(p.unitPrice) || 0;
          const totalPrice = qty * unitPrice;
          partsSubtotal += totalPrice;

          if (p.partId) {
            const stockItem = await prisma.inventoryPart.findUnique({
              where: { id: p.partId },
            });

            if (stockItem) {
              if (stockItem.quantity < qty) {
                return res.status(400).json({
                  error: `Insufficient stock for "${stockItem.name}". Available: ${stockItem.quantity}, Requested: ${qty}`,
                });
              }

              await prisma.inventoryPart.update({
                where: { id: p.partId },
                data: { quantity: { decrement: qty } },
              });
            }
          }

          partsToCreate.push({
            partId: p.partId || null,
            partName: p.partName || p.name || 'Custom Part',
            partNumber: p.partNumber || '',
            category: p.category || '',
            quantity: qty,
            unitPrice,
            totalPrice,
          });
        }
      }

      const subTotal = labourSubtotal + partsSubtotal;
      const vatAmount = parseFloat((subTotal * 0.15).toFixed(2));
      const grandTotal = subTotal + vatAmount;

      const normalizedConditionsJson = Array.isArray(conditions)
        ? JSON.stringify(conditions)
        : typeof conditions === 'string'
        ? conditions
        : null;

      const resolvedNotes =
        conditionNotes ||
        (Array.isArray(conditions) && conditions.length > 0
          ? `Verified (${conditions.length} items): ${conditions.join(', ')}`
          : '');

      const finalStatus =
        requestedStatus && String(requestedStatus).toUpperCase() === 'TERMINATED' ? 'TERMINATED' : 'ACTIVE';

      const parsedEntryDate = entryDate ? new Date(entryDate) : new Date();

      const jobCard = await prisma.jobCard.create({
        data: {
          cardNumber: finalCardNumber,
          customerId: finalCustomerId,
          vehicleId: finalVehicleId,
          mechanicId: mechanicId || null,
          proformaId: proformaId || null,
          odoMeter: parseInt(odoMeter, 10) || 0,
          fuelLevel: fuelLevel || '1/2',
          conditions: normalizedConditionsJson,
          conditionNotes: resolvedNotes,
          pricingOption: pricingOption || 'SEPARATE',
          status: finalStatus,
          paymentStatus: 'UNPAID',
          entryDate: isNaN(parsedEntryDate.getTime()) ? new Date() : parsedEntryDate,
          closedDate: finalStatus === 'TERMINATED' ? new Date() : null,
          labourSubtotal,
          partsSubtotal,
          subTotal,
          vatAmount,
          grandTotal,
          skipCardNumber: isSkippedCard,
          services: {
            create: Array.isArray(services)
              ? services.map((s: any) => ({
                  description: s.description || s.name,
                  category: s.category || '',
                  cost: parseFloat(s.cost) || 0,
                  status: 'PENDING',
                }))
              : [],
          },
          parts: {
            create: partsToCreate,
          },
        },
        include: {
          customer: true,
          vehicle: true,
          mechanic: true,
          services: true,
          parts: true,
        },
      });

      await prisma.auditLog.create({
        data: {
          username: user?.username || 'system',
          action: 'CREATE',
          entity: 'JOB_CARD',
          entityId: jobCard.id,
          details: `Created Job Card ${jobCard.cardNumber} (${finalStatus}) for vehicle ${
            jobCard.vehicle.plateNumber || 'No Plate'
          }`,
        },
      });

      return res.status(201).json(jobCard);
    } catch (error: any) {
      console.error('Create Job Card error:', error);
      if (error.code === 'P2002') {
        const target = Array.isArray(error.meta?.target) ? error.meta.target.join(', ') : '';
        if (target.includes('plateNumber')) {
          return res.status(400).json({ error: 'A vehicle with that Plate Number already exists.' });
        }
        return res.status(400).json({ error: 'A Job Card with that Card Number already exists.' });
      }
      return res.status(500).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
