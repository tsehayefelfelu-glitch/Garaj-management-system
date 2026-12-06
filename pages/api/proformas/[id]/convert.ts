import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';
import { getNextJobCardNumber } from '@/lib/sequence';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { id } = req.query;
  const proformaId = String(id);
  const user = getUserFromRequest(req);
  const { mechanicId, odoMeter, fuelLevel } = req.body;

  try {
    const proforma = await prisma.proforma.findUnique({
      where: { id: proformaId },
      include: {
        customer: true,
        vehicle: true,
        items: true,
      },
    });

    if (!proforma) {
      return res.status(404).json({ error: 'Proforma not found' });
    }

    if (proforma.status === 'CONVERTED') {
      return res.status(400).json({ error: 'This Proforma has already been converted to a Job Card' });
    }

    const cardNumber = await getNextJobCardNumber();

    // Map repair items to JobCardService
    const repairServices = proforma.items
      .filter((i) => i.itemType === 'REPAIR')
      .map((i) => ({
        description: i.description,
        category: i.category || 'Repair Work',
        cost: i.totalPrice,
        status: 'PENDING',
      }));

    const replaceItems = proforma.items.filter((i) => i.itemType === 'REPLACE');

    const jobCard = await prisma.$transaction(async (tx) => {
      // Deduct inventory stock for any linked inventory parts so PUT/DELETE stock sync stays exact
      for (const i of replaceItems) {
        if (i.partId) {
          const stockItem = await tx.inventoryPart.findUnique({ where: { id: i.partId } });
          if (stockItem) {
            if (stockItem.quantity < i.quantity) {
              const err: any = new Error(
                `Insufficient stock for "${stockItem.name}". Available: ${stockItem.quantity}, Required: ${i.quantity}`
              );
              err.statusCode = 400;
              throw err;
            }
            await tx.inventoryPart.update({
              where: { id: i.partId },
              data: { quantity: { decrement: i.quantity } },
            });
          }
        }
      }

      const replaceParts = replaceItems.map((i) => ({
        partId: i.partId || null,
        partName: i.description,
        category: i.category || 'Replacement Part',
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        totalPrice: i.totalPrice,
      }));

      const createdCard = await tx.jobCard.create({
        data: {
          cardNumber,
          proformaId: proforma.id,
          customerId: proforma.customerId,
          vehicleId: proforma.vehicleId,
          mechanicId: mechanicId || null,
          odoMeter: odoMeter ? parseInt(odoMeter, 10) : 0,
          fuelLevel: fuelLevel || '1/2',
          conditionNotes: `Converted from Proforma ${proforma.proformaNumber}${
            proforma.claimNumber ? ` (Claim: ${proforma.claimNumber})` : ''
          }`,
          pricingOption: proforma.pricingOption || 'SEPARATE',
          status: 'ACTIVE',
          paymentStatus: 'UNPAID',
          labourSubtotal: proforma.labourSubtotal,
          partsSubtotal: proforma.partsSubtotal,
          subTotal: proforma.subTotal,
          vatAmount: proforma.vatAmount,
          fuelLubricants: proforma.fuelLubricants,
          grandTotal: proforma.grandTotal,
          services: {
            create: repairServices,
          },
          parts: {
            create: replaceParts,
          },
        },
        include: {
          customer: true,
          vehicle: true,
          services: true,
          parts: true,
        },
      });

      await tx.proforma.update({
        where: { id: proformaId },
        data: { status: 'CONVERTED' },
      });

      return createdCard;
    });

    await prisma.auditLog.create({
      data: {
        username: user?.username || 'system',
        action: 'CONVERT',
        entity: 'PROFORMA',
        entityId: proforma.id,
        details: `Converted Proforma ${proforma.proformaNumber} to Job Card ${jobCard.cardNumber}`,
      },
    });

    return res.status(200).json({
      message: 'Proforma converted successfully to Job Card',
      jobCard,
    });
  } catch (error: any) {
    console.error('Convert proforma error:', error);
    if (error.statusCode === 400) {
      return res.status(400).json({ error: error.message });
    }
    return res.status(500).json({ error: error.message });
  }
}
