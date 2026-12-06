import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';
import { calculatePricingTotals } from '@/lib/pricingOptions';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  const cardId = String(id);

  if (req.method === 'GET') {
    const user = getUserFromRequest(req);
    if (user?.role === 'STOREKEEPER') {
      return res.status(403).json({ error: 'Access denied: Storekeepers only have access to Inventory/Store' });
    }

    try {
      const jobCard = await prisma.jobCard.findUnique({
        where: { id: cardId },
        include: {
          customer: true,
          vehicle: true,
          mechanic: true,
          services: true,
          parts: true,
          invoices: true,
          proforma: true,
        },
      });

      if (!jobCard) {
        return res.status(404).json({ error: 'Job Card not found' });
      }

      if (user?.role === 'MECHANIC' && jobCard.mechanicId !== user.id) {
        return res.status(403).json({ error: 'Access denied: You can only view job cards assigned to you' });
      }

      return res.status(200).json(jobCard);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'PUT') {
    const user = getUserFromRequest(req);
    const {
      status,
      paymentStatus,
      quotationSent,
      conditionNotes,
      conditions,
      odoMeter,
      fuelLevel,
      mechanicId,
      cardNumber,
      skipCardNumber,
      entryDate,
      pricingOption,
      aggregateServicesTotal,
      aggregatePartsTotal,
      aggregateCombinedTotal,
      fuelLubricants,
      customer: customerData,
      vehicle: vehicleData,
      services,
      parts,
    } = req.body;

    try {
      const existing = await prisma.jobCard.findUnique({
        where: { id: cardId },
        include: { parts: true, services: true },
      });

      if (!existing) {
        return res.status(404).json({ error: 'Job Card not found' });
      }

      // Run updates & inventory reconciliation atomically
      const updated = await prisma.$transaction(async (tx) => {
        if (customerData && existing.customerId) {
          await tx.customer.update({
            where: { id: existing.customerId },
            data: {
              name: customerData.name !== undefined ? String(customerData.name).trim() : undefined,
              phone: customerData.phone !== undefined ? String(customerData.phone).trim() : undefined,
              customerType: customerData.customerType || undefined,
              tinNumber:
                customerData.tinNumber !== undefined
                  ? customerData.tinNumber
                    ? String(customerData.tinNumber).trim()
                    : null
                  : undefined,
              withholds: customerData.withholds !== undefined ? Boolean(customerData.withholds) : undefined,
              governmentVoucher:
                customerData.governmentVoucher !== undefined
                  ? Boolean(customerData.governmentVoucher)
                  : undefined,
            },
          });
        }

        if (vehicleData && existing.vehicleId) {
          const skipPlate =
            vehicleData.skipPlateNumber !== undefined ? Boolean(vehicleData.skipPlateNumber) : undefined;
          const nextPlate =
            skipPlate === true
              ? null
              : vehicleData.plateNumber !== undefined
              ? String(vehicleData.plateNumber).trim()
                ? String(vehicleData.plateNumber).toUpperCase().trim()
                : null
              : undefined;

          await tx.vehicle.update({
            where: { id: existing.vehicleId },
            data: {
              skipPlateNumber: skipPlate,
              plateNumber: nextPlate,
              chassisNumber:
                vehicleData.chassisNumber !== undefined ? String(vehicleData.chassisNumber).trim() : undefined,
              make: vehicleData.make || undefined,
              model: vehicleData.model !== undefined ? vehicleData.model : undefined,
            },
          });
        }

        // Sync services if provided
        let currentServices: any[] = existing.services;
        if (Array.isArray(services)) {
          await tx.jobCardService.deleteMany({ where: { jobCardId: cardId } });
          if (services.length > 0) {
            await tx.jobCardService.createMany({
              data: services.map((s: any) => ({
                jobCardId: cardId,
                description: s.description || s.name,
                category: s.category || '',
                cost: parseFloat(s.cost) || 0,
                status: s.status || 'PENDING',
              })),
            });
          }
          currentServices = services;
        }

        // Sync parts + inventory stock reconciliation if provided
        let currentParts: any[] = existing.parts;
        if (Array.isArray(parts)) {
          // 1. Restore previously deducted stock on this job card
          for (const oldPart of existing.parts) {
            if (oldPart.partId) {
              await tx.inventoryPart.update({
                where: { id: oldPart.partId },
                data: { quantity: { increment: oldPart.quantity } },
              });
            }
          }

          await tx.jobCardPart.deleteMany({ where: { jobCardId: cardId } });

          const partsToInsert: any[] = [];
          for (const p of parts) {
            const qty = parseInt(p.quantity, 10) || 1;
            const unitPrice = parseFloat(p.unitPrice) || 0;
            const totalPrice = p.totalPrice !== undefined ? parseFloat(p.totalPrice) || 0 : qty * unitPrice;

            if (p.partId) {
              const stockItem = await tx.inventoryPart.findUnique({ where: { id: p.partId } });
              if (stockItem) {
                if (stockItem.quantity < qty) {
                  const err: any = new Error(
                    `Insufficient stock for "${stockItem.name}". Available: ${stockItem.quantity}, Requested: ${qty}`
                  );
                  err.statusCode = 400;
                  throw err;
                }
                await tx.inventoryPart.update({
                  where: { id: p.partId },
                  data: { quantity: { decrement: qty } },
                });
              }
            }

            partsToInsert.push({
              jobCardId: cardId,
              partId: p.partId || null,
              partName: p.partName || p.name || 'Custom Part',
              partNumber: p.partNumber || '',
              category: p.category || '',
              quantity: qty,
              unitPrice,
              totalPrice,
            });
          }

          if (partsToInsert.length > 0) {
            await tx.jobCardPart.createMany({ data: partsToInsert });
          }
          currentParts = partsToInsert;
        }

        const effectivePricingOption = pricingOption || existing.pricingOption || 'SEPARATE';
        const effectiveFuel =
          fuelLubricants !== undefined ? parseFloat(fuelLubricants) || 0 : existing.fuelLubricants || 0;

        const shouldRecalcTotals =
          Array.isArray(services) ||
          Array.isArray(parts) ||
          pricingOption !== undefined ||
          aggregateServicesTotal !== undefined ||
          aggregatePartsTotal !== undefined ||
          aggregateCombinedTotal !== undefined ||
          fuelLubricants !== undefined;

        const totals = shouldRecalcTotals
          ? calculatePricingTotals({
              pricingOption: effectivePricingOption,
              services: currentServices,
              parts: currentParts,
              aggregateServicesTotal,
              aggregatePartsTotal,
              aggregateCombinedTotal,
              fuelLubricants: effectiveFuel,
            })
          : null;

        const nextSkippedCard =
          skipCardNumber !== undefined ? Boolean(skipCardNumber) : existing.skipCardNumber;
        let nextCardNumber = existing.cardNumber;
        if (skipCardNumber === true && !existing.skipCardNumber) {
          nextCardNumber = `SKIP-${Date.now().toString().slice(-6)}`;
        } else if (skipCardNumber !== true && cardNumber !== undefined && String(cardNumber).trim()) {
          nextCardNumber = String(cardNumber).trim();
        }

        const normalizedConditionsJson =
          conditions !== undefined
            ? Array.isArray(conditions)
              ? JSON.stringify(conditions)
              : typeof conditions === 'string'
              ? conditions
              : null
            : undefined;

        const resolvedNotes =
          conditionNotes !== undefined
            ? conditionNotes
            : Array.isArray(conditions)
            ? `Verified (${conditions.length} items): ${conditions.join(', ')}`
            : undefined;

        const parsedEntryDate = entryDate ? new Date(entryDate) : undefined;

        return tx.jobCard.update({
          where: { id: cardId },
          data: {
            status: status || undefined,
            paymentStatus: paymentStatus || undefined,
            quotationSent: quotationSent !== undefined ? Boolean(quotationSent) : undefined,
            pricingOption: pricingOption || undefined,
            cardNumber: nextCardNumber,
            skipCardNumber: nextSkippedCard,
            entryDate: parsedEntryDate && !isNaN(parsedEntryDate.getTime()) ? parsedEntryDate : undefined,
            conditions: normalizedConditionsJson,
            conditionNotes: resolvedNotes,
            odoMeter: odoMeter !== undefined ? parseInt(odoMeter, 10) || 0 : undefined,
            fuelLevel: fuelLevel || undefined,
            mechanicId: mechanicId !== undefined ? mechanicId || null : undefined,
            fuelLubricants: fuelLubricants !== undefined ? effectiveFuel : undefined,
            ...(totals
              ? {
                  labourSubtotal: totals.labourSubtotal,
                  partsSubtotal: totals.partsSubtotal,
                  subTotal: totals.subTotal,
                  vatAmount: totals.vatAmount,
                  grandTotal: totals.grandTotal,
                }
              : {}),
          },
          include: {
            customer: true,
            vehicle: true,
            mechanic: true,
            services: true,
            parts: true,
            invoices: true,
          },
        });
      });

      await prisma.auditLog.create({
        data: {
          username: user?.username || 'system',
          action: 'UPDATE',
          entity: 'JOB_CARD',
          entityId: updated.id,
          details: `Updated Job Card ${updated.cardNumber} (Grand Total: ETB ${updated.grandTotal})`,
        },
      });

      return res.status(200).json(updated);
    } catch (error: any) {
      if (error.statusCode === 400) {
        return res.status(400).json({ error: error.message });
      }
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

  if (req.method === 'DELETE') {
    const user = getUserFromRequest(req);
    try {
      const jobCard = await prisma.jobCard.findUnique({
        where: { id: cardId },
        include: { parts: true },
      });

      if (!jobCard) {
        return res.status(404).json({ error: 'Job Card not found' });
      }

      for (const p of jobCard.parts) {
        if (p.partId) {
          await prisma.inventoryPart.update({
            where: { id: p.partId },
            data: { quantity: { increment: p.quantity } },
          });
        }
      }

      await prisma.jobCardService.deleteMany({ where: { jobCardId: cardId } });
      await prisma.jobCardPart.deleteMany({ where: { jobCardId: cardId } });
      await prisma.invoice.deleteMany({ where: { jobCardId: cardId } });

      await prisma.jobCard.delete({
        where: { id: cardId },
      });

      await prisma.auditLog.create({
        data: {
          username: user?.username || 'system',
          action: 'DELETE',
          entity: 'JOB_CARD',
          entityId: cardId,
          details: `Deleted Job Card ${jobCard.cardNumber} and restored parts back to inventory`,
        },
      });

      return res.status(200).json({ message: 'Job Card deleted successfully and stock refunded' });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
