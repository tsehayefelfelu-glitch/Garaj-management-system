import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { normalizePurchaseRequestItems } from '@/lib/purchaseRequests';

const allowedRoles = ['ADMIN', 'MANAGER', 'STOREKEEPER'];
const statuses = ['PENDING', 'APPROVED', 'PURCHASED', 'CANCELLED'];

const normalizeUpdateText = (value: unknown) =>
  value === undefined ? undefined : String(value || '').trim() || null;

async function resolveReceivedStore(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  requestId: string,
  recordedStore: string | null
) {
  if (recordedStore) return recordedStore;
  const audit = await tx.auditLog.findFirst({
    where: {
      entity: 'PURCHASE_REQUEST',
      entityId: requestId,
      details: { contains: 'stock into ' },
    },
    orderBy: { createdAt: 'desc' },
  });
  if (!audit?.details) return null;
  if (audit.details.endsWith('WAREHOUSE')) return 'WAREHOUSE';
  if (audit.details.endsWith('INVENTORY')) return 'INVENTORY';
  return null;
}

async function applyReceivedItemToStore(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  receiveTo: string,
  item: ReturnType<typeof normalizePurchaseRequestItems>['items'][number]
) {
  const partNumber = item.partNumber!.trim();
  const baseCreate = {
    partNumber,
    name: item.partName,
    category: item.category || 'General',
    unit: item.unit,
    quantity: item.requestedQty,
    buyingPrice: item.estimatedUnitPrice,
    sellingPrice: item.estimatedUnitPrice,
  };
  const updateData = {
    quantity: { increment: item.requestedQty },
    ...(item.estimatedUnitPrice > 0 ? { buyingPrice: item.estimatedUnitPrice } : {}),
  };

  if (receiveTo === 'WAREHOUSE') {
    await tx.warehouseItem.upsert({ where: { partNumber }, update: updateData, create: baseCreate });
  } else {
    await tx.inventoryPart.upsert({ where: { partNumber }, update: updateData, create: baseCreate });
  }
}

async function updatePurchasedItemPrices(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  existingItems: Array<{
    id: string;
    partNumber: string | null;
    partName: string;
    requestedQty: number;
    estimatedUnitPrice: number;
    remarks: string | null;
  }>,
  rawItems: unknown,
  targetStore: string | null
): Promise<{ totalAmount: number } | { error: string; statusCode: number }> {
  if (!Array.isArray(rawItems) || rawItems.length !== existingItems.length) {
    return {
      error: 'Items cannot be added or removed after stock has already been received',
      statusCode: 400,
    };
  }

  let totalAmount = 0;
  const seenIds = new Set<string>();
  for (let index = 0; index < rawItems.length; index++) {
    const incoming = rawItems[index];
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return { error: 'Each purchase request item must be an object', statusCode: 400 };
    }
    const input = incoming as Record<string, unknown>;
    const existingItem =
      typeof input.id === 'string'
        ? existingItems.find((row) => row.id === input.id)
        : existingItems[index];
    if (!existingItem || seenIds.has(existingItem.id)) {
      return { error: 'Unable to match unique purchase request item for price update', statusCode: 400 };
    }
    seenIds.add(existingItem.id);

    if (input.requestedQty !== undefined && Number(input.requestedQty) !== existingItem.requestedQty) {
      return {
        error: `Quantity for "${existingItem.partName}" cannot be changed after stock is received`,
        statusCode: 400,
      };
    }

    const unitPrice = Number(input.estimatedUnitPrice ?? existingItem.estimatedUnitPrice);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return { error: `Unit price for "${existingItem.partName}" must be non-negative`, statusCode: 400 };
    }
    const remarks =
      input.remarks === undefined
        ? existingItem.remarks
        : typeof input.remarks === 'string'
          ? input.remarks.trim() || null
          : null;

    const lineTotal = existingItem.requestedQty * unitPrice;
    totalAmount += lineTotal;

    await tx.purchaseRequestItem.update({
      where: { id: existingItem.id },
      data: { estimatedUnitPrice: unitPrice, totalEstimatedPrice: lineTotal, remarks },
    });

    if (existingItem.partNumber?.trim() && unitPrice > 0) {
      const partNumber = existingItem.partNumber.trim();
      if (targetStore === 'WAREHOUSE') {
        await tx.warehouseItem.updateMany({ where: { partNumber }, data: { buyingPrice: unitPrice } });
      } else if (targetStore === 'INVENTORY') {
        await tx.inventoryPart.updateMany({ where: { partNumber }, data: { buyingPrice: unitPrice } });
      }
    }
  }

  return { totalAmount };
}

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  const requestId = String(req.query.id || '');

  if (req.method === 'GET') {
    try {
      const request = await prisma.purchaseRequest.findUnique({
        where: { id: requestId },
        include: { items: true },
      });
      if (!request) return res.status(404).json({ error: 'Purchase request not found' });
      return res.status(200).json(request);
    } catch (error) {
      console.error('Fetch purchase request failed:', error);
      return res.status(500).json({ error: 'Failed to fetch purchase request' });
    }
  }

  if (req.method === 'PUT') {
    const status = req.body?.status === undefined ? undefined : String(req.body.status).toUpperCase();
    const receiveTo = req.body?.receiveTo === undefined ? undefined : String(req.body.receiveTo).toUpperCase();
    if (status && !statuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid purchase request status' });
    }
    if (receiveTo && !['WAREHOUSE', 'INVENTORY'].includes(receiveTo)) {
      return res.status(400).json({ error: 'Receive destination must be WAREHOUSE or INVENTORY' });
    }
    if (receiveTo && status !== 'PURCHASED') {
      return res.status(400).json({ error: 'Choose PURCHASED status to receive stock' });
    }
    if (
      req.body?.priority !== undefined &&
      !['NORMAL', 'URGENT'].includes(String(req.body.priority).toUpperCase())
    ) {
      return res.status(400).json({ error: 'Priority must be NORMAL or URGENT' });
    }

    const requestDate =
      req.body?.requestDate === undefined ? undefined : new Date(req.body.requestDate);
    if (requestDate && Number.isNaN(requestDate.getTime())) {
      return res.status(400).json({ error: 'Request date is invalid' });
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.purchaseRequest.findUnique({
          where: { id: requestId },
          include: { items: true },
        });
        if (!existing) return { error: 'Purchase request not found', statusCode: 404 };

        if (existing.status === 'PURCHASED' && receiveTo) {
          return { error: 'Stock has already been received for this request', statusCode: 409 };
        }
        if (existing.status === 'PURCHASED' && status && status !== 'PURCHASED') {
          return { error: 'Received purchase requests cannot change status', statusCode: 409 };
        }
        if (receiveTo && existing.status !== 'APPROVED') {
          return { error: 'Only approved purchase requests can be received', statusCode: 409 };
        }

        let normalizedItems: ReturnType<typeof normalizePurchaseRequestItems> | undefined;
        let purchasedTotalAmount: number | undefined;

        if (existing.status === 'PURCHASED' && req.body?.items !== undefined) {
          const targetStore = await resolveReceivedStore(tx, requestId, existing.receivedTo);
          const priceUpdate = await updatePurchasedItemPrices(
            tx,
            existing.items,
            req.body.items,
            targetStore
          );
          if ('error' in priceUpdate) return priceUpdate;
          purchasedTotalAmount = priceUpdate.totalAmount;
        } else if (req.body?.items !== undefined) {
          try {
            normalizedItems = normalizePurchaseRequestItems(req.body.items);
          } catch (error) {
            return {
              error: error instanceof Error ? error.message : 'Invalid request items',
              statusCode: 400,
            };
          }
        }

        if (receiveTo) {
          const itemsToReceive = normalizedItems?.items || existing.items;
          const missingPart = itemsToReceive.find((item) => !item.partNumber?.trim());
          if (missingPart) {
            return {
              error: `Part number is required before receiving "${missingPart.partName}" into stock`,
              statusCode: 400,
            };
          }
          const claimed = await tx.purchaseRequest.updateMany({
            where: { id: requestId, status: 'APPROVED' },
            data: { status: 'PURCHASED', receivedTo: receiveTo },
          });
          if (claimed.count !== 1) {
            return { error: 'Purchase request is no longer available for receiving', statusCode: 409 };
          }

          for (const item of itemsToReceive) {
            await applyReceivedItemToStore(tx, receiveTo, item);
          }
        }

        if (normalizedItems) {
          await tx.purchaseRequestItem.deleteMany({ where: { purchaseRequestId: requestId } });
        }
        const updated = await tx.purchaseRequest.update({
          where: { id: requestId },
          data: {
            status,
            receivedTo: receiveTo ?? existing.receivedTo ?? undefined,
            requestDate,
            supplierName: normalizeUpdateText(req.body?.supplierName),
            priority:
              req.body?.priority === undefined ? undefined : String(req.body.priority).toUpperCase(),
            notes: normalizeUpdateText(req.body?.notes),
            ...(purchasedTotalAmount !== undefined ? { totalEstimatedAmount: purchasedTotalAmount } : {}),
            ...(normalizedItems
              ? {
                  totalEstimatedAmount: normalizedItems.totalEstimatedAmount,
                  items: { create: normalizedItems.items },
                }
              : {}),
          },
          include: { items: true },
        });

        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'UPDATE',
            entity: 'PURCHASE_REQUEST',
            entityId: updated.id,
            details: receiveTo
              ? `Received ${updated.requestNumber} stock into ${receiveTo}`
              : `Updated purchase request ${updated.requestNumber}`,
          },
        });
        return { request: updated };
      });

      if ('error' in result) return res.status(result.statusCode).json({ error: result.error });
      return res.status(200).json(result.request);
    } catch (error) {
      console.error('Update purchase request failed:', error);
      return res.status(500).json({ error: 'Failed to update purchase request' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const result = await prisma.$transaction(async (tx) => {
        const request = await tx.purchaseRequest.findUnique({ where: { id: requestId } });
        if (!request) return false;
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'DELETE',
            entity: 'PURCHASE_REQUEST',
            entityId: request.id,
            details: `Deleted purchase request ${request.requestNumber}`,
          },
        });
        await tx.purchaseRequest.delete({ where: { id: requestId } });
        return true;
      });
      if (!result) return res.status(404).json({ error: 'Purchase request not found' });
      return res.status(200).json({ message: 'Purchase request deleted successfully' });
    } catch (error) {
      console.error('Delete purchase request failed:', error);
      return res.status(500).json({ error: 'Failed to delete purchase request' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, allowedRoles);
