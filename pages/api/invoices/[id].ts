import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  const invoiceId = String(id);

  if (req.method === 'GET') {
    try {
      const invoice = await prisma.invoice.findFirst({
        where: {
          OR: [
            { id: invoiceId },
            { jobCardId: invoiceId },
          ],
        },
        include: {
          customer: true,
          vehicle: true,
          jobCard: {
            include: {
              customer: true,
              vehicle: true,
              mechanic: true,
              services: true,
              parts: true,
            },
          },
        },
      });

      if (!invoice) {
        return res.status(404).json({ error: 'Invoice not found' });
      }

      return res.status(200).json(invoice);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
