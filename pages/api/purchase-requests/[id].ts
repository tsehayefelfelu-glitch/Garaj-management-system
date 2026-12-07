import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { normalizePurchaseRequestItems } from '@/lib/purchaseRequests';

const allowedRoles = ['ADMIN', 'MANAGER', 'STOREKEEPER'];
const statuses = ['PENDING', 'APPROVED', 'PURCHASED', 'CANCELLED'];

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

    let normalizedItems: ReturnType<typeof normalizePurchaseRequestItems> | undefined;
    if (req.body?.items !== undefined) {
      try {
        normalizedItems = normalizePurchaseRequestItems(req.body.items);
      } catch (error) {
        return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid request items' });
      }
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
        if (receiveTo && existing.status !== 'APPROVED') {
          return { error: 'Only approved purchase requests can be received', statusCode: 409 };
        }

        const itemsToReceive = normalizedItems?.items || existing.items;
        if (receiveTo) {
          const missingPart = itemsToReceive.find((item) => !item.partNumber?.trim());
          if (missingPart) {
            return {
              error: `Part number is required before receiving "${missingPart.partName}" into stock`,
              statusCode: 400,
            };
          }
          const claimed = await tx.purchaseRequest.updateMany({
            where: { id: requestId, status: 'APPROVED' },
            data: { status: 'PURCHASED' },
          });
          if (claimed.count !== 1) {
            return { error: 'Purchase request is no longer available for receiving', statusCode: 409 };
          }

          for (const item of itemsToReceive) {
            const partNumber = item.partNumber!.trim();
            if (receiveTo === 'WAREHOUSE') {
              await tx.warehouseItem.upsert({
                where: { partNumber },
                update: { quantity: { increment: item.requestedQty } },
                create: {
                  partNumber,
                  name: item.partName,
                  category: item.category || 'General',
                  unit: item.unit,
                  quantity: item.requestedQty,
                  buyingPrice: item.estimatedUnitPrice,
                  sellingPrice: item.estimatedUnitPrice,
                },
              });
            } else {
              await tx.inventoryPart.upsert({
                where: { partNumber },
                update: { quantity: { increment: item.requestedQty } },
                create: {
                  partNumber,
                  name: item.partName,
                  category: item.category || 'General',
                  unit: item.unit,
                  quantity: item.requestedQty,
                  buyingPrice: item.estimatedUnitPrice,
                  sellingPrice: item.estimatedUnitPrice,
                },
              });
            }
          }
        }

        if (normalizedItems) {
          await tx.purchaseRequestItem.deleteMany({ where: { purchaseRequestId: requestId } });
        }
        const updated = await tx.purchaseRequest.update({
          where: { id: requestId },
          data: {
            status,
            requestDate,
            supplierName:
              req.body?.supplierName === undefined
                ? undefined
                : String(req.body.supplierName || '').trim() || null,
            priority:
              req.body?.priority === undefined ? undefined : String(req.body.priority).toUpperCase(),
            notes: req.body?.notes === undefined ? undefined : String(req.body.notes || '').trim() || null,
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
