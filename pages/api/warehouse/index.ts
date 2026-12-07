import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

const allowedRoles = ['ADMIN', 'MANAGER', 'STOREKEEPER'];

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const lowStock = req.query.lowStock === 'true';
    try {
      const [items, transfers, stockSummary, transferCount] = await Promise.all([
        prisma.warehouseItem.findMany({
          where: {
            category: category && category !== 'ALL' ? category : undefined,
            OR: search
              ? [
                  { partNumber: { contains: search, mode: 'insensitive' } },
                  { name: { contains: search, mode: 'insensitive' } },
                  { category: { contains: search, mode: 'insensitive' } },
                  { location: { contains: search, mode: 'insensitive' } },
                ]
              : undefined,
          },
          orderBy: { name: 'asc' },
        }),
        prisma.stockTransfer.findMany({
          include: { warehouseItem: true, inventoryPart: true },
          orderBy: { transferDate: 'desc' },
        }),
        prisma.warehouseItem.findMany({ select: { quantity: true, lowStockAlert: true } }),
        prisma.stockTransfer.count(),
      ]);
      return res.status(200).json({
        items: lowStock ? items.filter((item) => item.quantity <= item.lowStockAlert) : items,
        transfers,
        summary: {
          skuCount: stockSummary.length,
          totalUnits: stockSummary.reduce((sum, item) => sum + item.quantity, 0),
          lowStockCount: stockSummary.filter((item) => item.quantity <= item.lowStockAlert).length,
          transferCount,
        },
      });
    } catch (error) {
      console.error('Fetch warehouse data failed:', error);
      return res.status(500).json({ error: 'Failed to fetch warehouse data' });
    }
  }

  if (req.method === 'POST') {
    const partNumber = typeof req.body?.partNumber === 'string' ? req.body.partNumber.trim() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const quantity = Number(req.body?.quantity ?? 0);
    if (!partNumber || !name) return res.status(400).json({ error: 'Part number and name are required' });
    if (!Number.isInteger(quantity) || quantity < 0) {
      return res.status(400).json({ error: 'Quantity must be a non-negative whole number' });
    }
    const buyingPrice = Number(req.body?.buyingPrice ?? 0);
    const sellingPrice = Number(req.body?.sellingPrice ?? 0);
    const lowStockAlert = Number(req.body?.lowStockAlert ?? 5);
    if (!Number.isFinite(buyingPrice) || buyingPrice < 0 || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
      return res.status(400).json({ error: 'Prices must be non-negative numbers' });
    }
    if (!Number.isInteger(lowStockAlert) || lowStockAlert < 0) {
      return res.status(400).json({ error: 'Low-stock alert must be a non-negative whole number' });
    }

    try {
      const item = await prisma.$transaction(async (tx) => {
        const saved = await tx.warehouseItem.upsert({
          where: { partNumber },
          update: {
            quantity: { increment: quantity },
            name,
            category: String(req.body?.category || 'General').trim(),
            unit: String(req.body?.unit || 'Pcs').trim(),
            buyingPrice,
            sellingPrice,
            lowStockAlert,
            location: String(req.body?.location || '').trim() || null,
            notes: String(req.body?.notes || '').trim() || null,
          },
          create: {
            partNumber,
            name,
            category: String(req.body?.category || 'General').trim(),
            quantity,
            unit: String(req.body?.unit || 'Pcs').trim(),
            buyingPrice,
            sellingPrice,
            lowStockAlert,
            location: String(req.body?.location || '').trim() || null,
            notes: String(req.body?.notes || '').trim() || null,
          },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'CREATE',
            entity: 'WAREHOUSE',
            entityId: saved.id,
            details: `Added ${quantity} units of ${saved.partNumber} - ${saved.name} to backup warehouse`,
          },
        });
        return saved;
      });
      return res.status(201).json(item);
    } catch (error) {
      console.error('Add warehouse stock failed:', error);
      return res.status(500).json({ error: 'Failed to add warehouse stock' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, allowedRoles);
