import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';
import { calculatePricingTotals } from '@/lib/pricingOptions';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  const proformaId = String(id);

  if (req.method === 'GET') {
    try {
      const proforma = await prisma.proforma.findUnique({
        where: { id: proformaId },
        include: {
          customer: true,
          vehicle: true,
          items: true,
          jobCards: true,
        },
      });

      if (!proforma) {
        return res.status(404).json({ error: 'Proforma not found' });
      }

      return res.status(200).json(proforma);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'PUT') {
    const user = getUserFromRequest(req);
    const {
      status,
      notes,
      proformaDate,
      deliveryDays,
      pricingOption,
      items,
      aggregateServicesTotal,
      aggregatePartsTotal,
      aggregateCombinedTotal,
      fuelLubricants,
    } = req.body;

    try {
      const existing = await prisma.proforma.findUnique({
        where: { id: proformaId },
        include: { items: true },
      });

      if (!existing) {
        return res.status(404).json({ error: 'Proforma not found' });
      }

      let totalsUpdate: any = {};

      if (Array.isArray(items)) {
        await prisma.proformaItem.deleteMany({ where: { proformaId } });

        const itemsToCreate = items.map((it: any) => {
          const qty = parseInt(it.quantity, 10) || 1;
          const unitPrice = parseFloat(it.unitPrice) || 0;
          const totalPrice =
            it.totalPrice !== undefined ? parseFloat(it.totalPrice) || 0 : qty * unitPrice;

          return {
            proformaId,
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

        if (itemsToCreate.length > 0) {
          await prisma.proformaItem.createMany({ data: itemsToCreate });
        }

        const totals = calculatePricingTotals({
          pricingOption: pricingOption || existing.pricingOption,
          services: itemsToCreate.filter((i) => i.itemType === 'REPAIR').map((r) => ({ cost: r.totalPrice })),
          parts: itemsToCreate.filter((i) => i.itemType === 'REPLACE'),
          aggregateServicesTotal,
          aggregatePartsTotal,
          aggregateCombinedTotal,
          fuelLubricants: fuelLubricants !== undefined ? fuelLubricants : existing.fuelLubricants,
        });

        totalsUpdate = {
          labourSubtotal: totals.labourSubtotal,
          partsSubtotal: totals.partsSubtotal,
          subTotal: totals.subTotal,
          vatAmount: totals.vatAmount,
          grandTotal: totals.grandTotal,
        };
      }

      const parsedDate = proformaDate ? new Date(proformaDate) : undefined;

      const updated = await prisma.proforma.update({
        where: { id: proformaId },
        data: {
          status: status || undefined,
          notes: notes !== undefined ? notes : undefined,
          proformaDate: parsedDate && !isNaN(parsedDate.getTime()) ? parsedDate : undefined,
          deliveryDays: deliveryDays !== undefined ? parseInt(deliveryDays, 10) || 0 : undefined,
          pricingOption: pricingOption || undefined,
          fuelLubricants: fuelLubricants !== undefined ? parseFloat(fuelLubricants) || 0 : undefined,
          ...totalsUpdate,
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
          action: 'UPDATE',
          entity: 'PROFORMA',
          entityId: updated.id,
          details: `Updated Proforma ${updated.proformaNumber} (${updated.status})`,
        },
      });

      return res.status(200).json(updated);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'DELETE') {
    const user = getUserFromRequest(req);
    try {
      const proforma = await prisma.proforma.findUnique({
        where: { id: proformaId },
      });

      if (!proforma) {
        return res.status(404).json({ error: 'Proforma not found' });
      }

      await prisma.proformaItem.deleteMany({ where: { proformaId } });
      await prisma.proforma.delete({ where: { id: proformaId } });

      await prisma.auditLog.create({
        data: {
          username: user?.username || 'system',
          action: 'DELETE',
          entity: 'PROFORMA',
          entityId: proformaId,
          details: `Deleted Proforma ${proforma.proformaNumber}`,
        },
      });

      return res.status(200).json({ message: 'Proforma deleted successfully' });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
