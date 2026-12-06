import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    const { plate } = req.query;
    try {
      const vehicles = await prisma.vehicle.findMany({
        where: plate
          ? {
              plateNumber: { contains: String(plate), mode: 'insensitive' },
            }
          : undefined,
        include: {
          customer: true,
        },
        orderBy: { createdAt: 'desc' },
      });
      return res.status(200).json(vehicles);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'POST') {
    const { customerId, plateNumber, skipPlateNumber, make, model, chassisNumber, year, color } = req.body;
    const skipped = Boolean(skipPlateNumber);
    if (!customerId || (!plateNumber && !skipped) || !make) {
      return res.status(400).json({ error: 'Customer, Make, and Plate number (unless skipped) are required' });
    }

    try {
      const normalizedPlate =
        skipped || !plateNumber?.trim() ? null : String(plateNumber).toUpperCase().trim();

      const vehicle = await prisma.vehicle.create({
        data: {
          customerId,
          plateNumber: normalizedPlate,
          skipPlateNumber: skipped,
          make,
          model: model || '',
          chassisNumber: chassisNumber || '',
          color: color || '',
          year: year ? parseInt(year, 10) : undefined,
        },
        include: { customer: true },
      });
      return res.status(201).json(vehicle);
    } catch (error: any) {
      if (error.code === 'P2002') {
        return res.status(400).json({ error: 'A vehicle with that plate number already exists.' });
      }
      return res.status(500).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
