import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    const { q } = req.query;
    const queryStr = typeof q === 'string' ? q.trim() : '';

    try {
      const services = await prisma.servicesCatalog.findMany({
        where: queryStr
          ? {
              OR: [
                { name: { contains: queryStr, mode: 'insensitive' } },
                { category: { contains: queryStr, mode: 'insensitive' } },
                { code: { contains: queryStr, mode: 'insensitive' } },
              ],
            }
          : undefined,
        orderBy: { name: 'asc' },
      });
      return res.status(200).json(services);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'POST') {
    const { name, category, basePrice, description } = req.body;
    const trimmedName = typeof name === 'string' ? name.trim() : '';

    if (!trimmedName) {
      return res.status(400).json({ error: 'Service name is required' });
    }

    try {
      const existing = await prisma.servicesCatalog.findFirst({
        where: { name: { equals: trimmedName, mode: 'insensitive' } },
      });

      if (existing) {
        return res.status(200).json(existing);
      }

      const code = `SVC-CUST-${Date.now().toString(36).toUpperCase()}`;
      const created = await prisma.servicesCatalog.create({
        data: {
          code,
          name: trimmedName,
          category: category || 'Workshop Service',
          basePrice: parseFloat(basePrice) || 0,
          description: description || '',
        },
      });

      return res.status(201).json(created);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
