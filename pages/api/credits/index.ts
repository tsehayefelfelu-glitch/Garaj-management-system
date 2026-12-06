import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const [credits, creditCards] = await Promise.all([
        prisma.customerCredit.findMany({
          include: {
            customer: true,
          },
          orderBy: { remainingDue: 'desc' },
        }),
        prisma.jobCard.findMany({
          where: {
            OR: [
              { paymentStatus: 'CREDIT' },
              { status: 'TERMINATED', paymentStatus: 'UNPAID' },
              { quotationSent: true },
            ],
          },
          include: {
            customer: true,
            vehicle: true,
            invoices: true,
          },
          orderBy: { entryDate: 'desc' },
        }),
      ]);

      return res.status(200).json({ credits, creditCards });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'POST') {
    const user = getUserFromRequest(req);
    const { action, jobCardId, quotationSent, creditId, amountPaid, notes } = req.body;

    // Toggle / mark quotation sent on a Job Card (Screenshot 11)
    if (action === 'TOGGLE_QUOTATION' && jobCardId) {
      try {
        const updatedCard = await prisma.jobCard.update({
          where: { id: String(jobCardId) },
          data: { quotationSent: Boolean(quotationSent) },
        });
        await prisma.auditLog.create({
          data: {
            username: user?.username || 'system',
            action: 'UPDATE',
            entity: 'JOB_CARD',
            entityId: updatedCard.id,
            details: `Marked Quotation ${updatedCard.quotationSent ? 'Sent' : 'Unsent'} for Card ${updatedCard.cardNumber}`,
          },
        });
        return res.status(200).json(updatedCard);
      } catch (error: any) {
        return res.status(500).json({ error: error.message });
      }
    }

    // Mark credit job card settled / paid
    if (action === 'MARK_CARD_PAID' && jobCardId) {
      try {
        const card = await prisma.jobCard.findUnique({
          where: { id: String(jobCardId) },
          include: { customer: true },
        });
        if (!card) return res.status(404).json({ error: 'Job Card not found' });

        await prisma.jobCard.update({
          where: { id: card.id },
          data: { paymentStatus: 'PAID' },
        });
        await prisma.invoice.updateMany({
          where: { jobCardId: card.id },
          data: { status: 'PAID' },
        });

        // Also settle customer credit record if exists
        const existingCredit = await prisma.customerCredit.findFirst({
          where: { customerId: card.customerId },
        });
        if (existingCredit && existingCredit.remainingDue > 0) {
          const paidDelta = Math.min(existingCredit.remainingDue, card.grandTotal);
          await prisma.customerCredit.update({
            where: { id: existingCredit.id },
            data: {
              paidAmount: { increment: paidDelta },
              remainingDue: Math.max(0, existingCredit.remainingDue - paidDelta),
              lastPaymentAt: new Date(),
              notes: `${existingCredit.notes || ''} | Paid Card ${card.cardNumber}`,
            },
          });
        }

        return res.status(200).json({ message: 'Card payment recorded as PAID' });
      } catch (error: any) {
        return res.status(500).json({ error: error.message });
      }
    }

    if (!creditId || !amountPaid) {
      return res.status(400).json({ error: 'Credit ID and payment amount are required' });
    }

    try {
      const credit = await prisma.customerCredit.findUnique({
        where: { id: creditId },
      });

      if (!credit) {
        return res.status(404).json({ error: 'Credit record not found' });
      }

      const payment = parseFloat(amountPaid);
      const newPaid = credit.paidAmount + payment;
      const newDue = Math.max(0, credit.totalCredit - newPaid);

      const updated = await prisma.customerCredit.update({
        where: { id: creditId },
        data: {
          paidAmount: newPaid,
          remainingDue: newDue,
          lastPaymentAt: new Date(),
          notes: notes ? `${credit.notes || ''} | ${notes}` : credit.notes,
        },
        include: {
          customer: true,
        },
      });

      await prisma.auditLog.create({
        data: {
          username: user?.username || 'system',
          action: 'PAYMENT',
          entity: 'CREDIT',
          entityId: credit.id,
          details: `Recorded payment of ETB ${payment} for customer ${updated.customer.name}. Remaining due: ETB ${newDue}`,
        },
      });

      return res.status(200).json(updated);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
