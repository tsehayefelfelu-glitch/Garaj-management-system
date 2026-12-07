import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { getNextTransferNumber } from '@/lib/sequence';

const allowedRoles = ['ADMIN', 'MANAGER', 'STOREKEEPER'];
const directions = ['WAREHOUSE_TO_INVENTORY', 'INVENTORY_TO_WAREHOUSE'];

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const direction = String(req.body?.direction || '').toUpperCase();
  const partNumber = typeof req.body?.partNumber === 'string' ? req.body.partNumber.trim() : '';
  const quantity = Number(req.body?.quantity);
  if (!directions.includes(direction)) {
    return res.status(400).json({ error: 'Invalid transfer direction' });
  }
  if (!partNumber) return res.status(400).json({ error: 'Part number is required' });
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: 'Transfer quantity must be a positive whole number' });
  }

  try {
    const transferNumber = await getNextTransferNumber();
    const result = await prisma.$transaction(async (tx) => {
      let partName = '';
      let category = 'General';
      let unit = 'Pcs';
      let warehouseItemId: string | null = null;
      let inventoryPartId: string | null = null;

      if (direction === 'WAREHOUSE_TO_INVENTORY') {
        const warehouseItem = await tx.warehouseItem.findUnique({ where: { partNumber } });
        if (!warehouseItem) return { error: 'Part not found in backup warehouse', statusCode: 404 };
        const decremented = await tx.warehouseItem.updateMany({
          where: { id: warehouseItem.id, quantity: { gte: quantity } },
          data: { quantity: { decrement: quantity } },
        });
        if (decremented.count !== 1) {
          return { error: 'Insufficient backup warehouse stock', statusCode: 409 };
        }

        const inventoryPart = await tx.inventoryPart.upsert({
          where: { partNumber },
          update: { quantity: { increment: quantity } },
          create: {
            partNumber,
            name: warehouseItem.name,
            category: warehouseItem.category,
            unit: warehouseItem.unit,
            quantity,
            buyingPrice: warehouseItem.buyingPrice,
            sellingPrice: warehouseItem.sellingPrice,
            lowStockAlert: warehouseItem.lowStockAlert,
          },
        });
        partName = warehouseItem.name;
        category = warehouseItem.category;
        unit = warehouseItem.unit;
        warehouseItemId = warehouseItem.id;
        inventoryPartId = inventoryPart.id;
      } else {
        const inventoryPart = await tx.inventoryPart.findUnique({ where: { partNumber } });
        if (!inventoryPart) return { error: 'Part not found in front inventory', statusCode: 404 };
        const decremented = await tx.inventoryPart.updateMany({
          where: { id: inventoryPart.id, quantity: { gte: quantity } },
          data: { quantity: { decrement: quantity } },
        });
        if (decremented.count !== 1) {
          return { error: 'Insufficient front inventory stock', statusCode: 409 };
        }

        const warehouseItem = await tx.warehouseItem.upsert({
          where: { partNumber },
          update: { quantity: { increment: quantity } },
          create: {
            partNumber,
            name: inventoryPart.name,
            category: inventoryPart.category,
            unit: inventoryPart.unit,
            quantity,
            buyingPrice: inventoryPart.buyingPrice,
            sellingPrice: inventoryPart.sellingPrice,
            lowStockAlert: inventoryPart.lowStockAlert,
          },
        });
        partName = inventoryPart.name;
        category = inventoryPart.category;
        unit = inventoryPart.unit;
        warehouseItemId = warehouseItem.id;
        inventoryPartId = inventoryPart.id;
      }

      const transfer = await tx.stockTransfer.create({
        data: {
          transferNumber,
          direction,
          partNumber,
          partName,
          category,
          unit,
          quantity,
          transferredBy: user.fullName,
          notes: String(req.body?.notes || '').trim() || null,
          warehouseItemId,
          inventoryPartId,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: user.id,
          username: user.username,
          action: 'UPDATE',
          entity: 'STOCK_TRANSFER',
          entityId: transfer.id,
          details: `${transfer.transferNumber}: moved ${quantity} ${unit} of ${partNumber} (${direction})`,
        },
      });
      return { transfer };
    });

    if ('error' in result) return res.status(result.statusCode).json({ error: result.error });
    return res.status(201).json(result.transfer);
  } catch (error) {
    console.error('Stock transfer failed:', error);
    return res.status(500).json({ error: 'Failed to transfer stock' });
  }
}, allowedRoles);
