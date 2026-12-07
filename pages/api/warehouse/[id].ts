import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

const allowedRoles = ['ADMIN', 'MANAGER', 'STOREKEEPER'];

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  const id = String(req.query.id || '');

  if (req.method === 'GET') {
    try {
      const item = await prisma.warehouseItem.findUnique({ where: { id } });
      if (!item) return res.status(404).json({ error: 'Warehouse item not found' });
      return res.status(200).json(item);
    } catch (error) {
      console.error('Fetch warehouse item failed:', error);
      return res.status(500).json({ error: 'Failed to fetch warehouse item' });
    }
  }

  if (req.method === 'PUT') {
    try {
      const existing = await prisma.warehouseItem.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Warehouse item not found' });

      const adjustment = req.body?.adjustQuantity === undefined ? undefined : Number(req.body.adjustQuantity);
      const quantity = req.body?.quantity === undefined ? undefined : Number(req.body.quantity);
      const buyingPrice = req.body?.buyingPrice === undefined ? undefined : Number(req.body.buyingPrice);
      const sellingPrice = req.body?.sellingPrice === undefined ? undefined : Number(req.body.sellingPrice);
      const lowStockAlert = req.body?.lowStockAlert === undefined ? undefined : Number(req.body.lowStockAlert);
      if (adjustment !== undefined && (!Number.isInteger(adjustment) || existing.quantity + adjustment < 0)) {
        return res.status(400).json({ error: 'Stock adjustment must be a whole number and cannot make stock negative' });
      }
      if (quantity !== undefined && (!Number.isInteger(quantity) || quantity < 0)) {
        return res.status(400).json({ error: 'Quantity must be a non-negative whole number' });
      }
      if (
        (buyingPrice !== undefined && (!Number.isFinite(buyingPrice) || buyingPrice < 0)) ||
        (sellingPrice !== undefined && (!Number.isFinite(sellingPrice) || sellingPrice < 0))
      ) {
        return res.status(400).json({ error: 'Prices must be non-negative numbers' });
      }
      if (lowStockAlert !== undefined && (!Number.isInteger(lowStockAlert) || lowStockAlert < 0)) {
        return res.status(400).json({ error: 'Low-stock alert must be a non-negative whole number' });
      }

      const updated = await prisma.$transaction(async (tx) => {
        const saved = await tx.warehouseItem.update({
          where: { id },
          data: {
            name: req.body?.name === undefined ? undefined : String(req.body.name).trim(),
            category: req.body?.category === undefined ? undefined : String(req.body.category).trim(),
            unit: req.body?.unit === undefined ? undefined : String(req.body.unit).trim(),
            buyingPrice,
            sellingPrice,
            lowStockAlert,
            location: req.body?.location === undefined ? undefined : String(req.body.location).trim() || null,
            notes: req.body?.notes === undefined ? undefined : String(req.body.notes).trim() || null,
            quantity:
              adjustment !== undefined
                ? existing.quantity + adjustment
                : quantity !== undefined
                  ? quantity
                  : undefined,
          },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'UPDATE',
            entity: 'WAREHOUSE',
            entityId: id,
            details: `Updated ${saved.partNumber} (${saved.name}); quantity is ${saved.quantity}`,
          },
        });
        return saved;
      });
      return res.status(200).json(updated);
    } catch (error) {
      console.error('Update warehouse item failed:', error);
      return res.status(500).json({ error: 'Failed to update warehouse item' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const item = await prisma.warehouseItem.findUnique({ where: { id } });
      if (!item) return res.status(404).json({ error: 'Warehouse item not found' });
      await prisma.$transaction([
        prisma.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'DELETE',
            entity: 'WAREHOUSE',
            entityId: item.id,
            details: `Deleted warehouse item ${item.partNumber} - ${item.name}`,
          },
        }),
        prisma.warehouseItem.delete({ where: { id } }),
      ]);
      return res.status(200).json({ message: 'Warehouse item deleted successfully' });
    } catch (error) {
      console.error('Delete warehouse item failed:', error);
      return res.status(500).json({ error: 'Failed to delete warehouse item' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, allowedRoles);
