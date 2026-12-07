import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { getNextPurchaseRequestNumber } from '@/lib/sequence';
import { normalizePurchaseRequestItems } from '@/lib/purchaseRequests';

const allowedRoles = ['ADMIN', 'MANAGER', 'STOREKEEPER'];
const statuses = ['PENDING', 'APPROVED', 'PURCHASED', 'CANCELLED'];

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    if (status && status !== 'ALL' && !statuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid purchase request status' });
    }

    try {
      const requests = await prisma.purchaseRequest.findMany({
        where: {
          status: status && status !== 'ALL' ? status : undefined,
          OR: search
            ? [
                { requestNumber: { contains: search, mode: 'insensitive' } },
                { requestedBy: { contains: search, mode: 'insensitive' } },
                { supplierName: { contains: search, mode: 'insensitive' } },
                { items: { some: { partName: { contains: search, mode: 'insensitive' } } } },
                { items: { some: { partNumber: { contains: search, mode: 'insensitive' } } } },
              ]
            : undefined,
        },
        include: { items: true },
        orderBy: { requestDate: 'desc' },
      });

      return res.status(200).json(requests);
    } catch (error) {
      console.error('Fetch purchase requests failed:', error);
      return res.status(500).json({ error: 'Failed to fetch purchase requests' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { items, totalEstimatedAmount } = normalizePurchaseRequestItems(req.body?.items);
      const priority = String(req.body?.priority || 'NORMAL').toUpperCase();
      if (!['NORMAL', 'URGENT'].includes(priority)) {
        return res.status(400).json({ error: 'Priority must be NORMAL or URGENT' });
      }

      const parsedDate = req.body?.requestDate ? new Date(req.body.requestDate) : new Date();
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ error: 'Request date is invalid' });
      }

      const requestNumber = await getNextPurchaseRequestNumber();
      const request = await prisma.$transaction(async (tx) => {
        const created = await tx.purchaseRequest.create({
          data: {
            requestNumber,
            requestedBy: user.fullName,
            supplierName: String(req.body?.supplierName || '').trim() || null,
            priority,
            requestDate: parsedDate,
            totalEstimatedAmount,
            notes: String(req.body?.notes || '').trim() || null,
            items: { create: items },
          },
          include: { items: true },
        });

        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'CREATE',
            entity: 'PURCHASE_REQUEST',
            entityId: created.id,
            details: `Created purchase request ${created.requestNumber}`,
          },
        });
        return created;
      });

      return res.status(201).json(request);
    } catch (error) {
      if (error instanceof Error && !('code' in error)) {
        return res.status(400).json({ error: error.message });
      }
      console.error('Create purchase request failed:', error);
      return res.status(500).json({ error: 'Failed to create purchase request' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, allowedRoles);
