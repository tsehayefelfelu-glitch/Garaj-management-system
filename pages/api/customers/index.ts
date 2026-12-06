import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    const { q, name, phone, tin, plate } = req.query;
    const queryStr = typeof q === 'string' ? q.trim() : '';
    const nameStr = typeof name === 'string' ? name.trim() : '';
    const phoneStr = typeof phone === 'string' ? phone.trim() : '';
    const tinStr = typeof tin === 'string' ? tin.trim() : '';
    const plateStr = typeof plate === 'string' ? plate.trim() : '';

    try {
      const andFilters: any[] = [];

      if (queryStr) {
        andFilters.push({
          OR: [
            { name: { contains: queryStr, mode: 'insensitive' } },
            { phone: { contains: queryStr, mode: 'insensitive' } },
            { tinNumber: { contains: queryStr, mode: 'insensitive' } },
            {
              vehicles: {
                some: {
                  plateNumber: { contains: queryStr, mode: 'insensitive' },
                },
              },
            },
          ],
        });
      }

      if (nameStr) {
        andFilters.push({ name: { contains: nameStr, mode: 'insensitive' } });
      }
      if (phoneStr) {
        andFilters.push({ phone: { contains: phoneStr, mode: 'insensitive' } });
      }
      if (tinStr) {
        andFilters.push({ tinNumber: { contains: tinStr, mode: 'insensitive' } });
      }
      if (plateStr) {
        andFilters.push({
          vehicles: {
            some: {
              plateNumber: { contains: plateStr, mode: 'insensitive' },
            },
          },
        });
      }

      const customers = await prisma.customer.findMany({
        where: andFilters.length > 0 ? { AND: andFilters } : undefined,
        include: {
          vehicles: true,
          jobCards: {
            take: 3,
            orderBy: { entryDate: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return res.status(200).json(customers);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'POST') {
    const user = getUserFromRequest(req);
    const {
      customerType,
      name,
      phone,
      tinNumber,
      vatNumber,
      withholds,
      governmentVoucher,
      address,
      kebele,
      houseNo,
      vehicle,
    } = req.body;

    if (!name || !String(name).trim() || !phone || !String(phone).trim()) {
      return res.status(400).json({ error: 'Customer name and phone number are required' });
    }

    try {
      const shouldCreateVehicle =
        vehicle && (Boolean(vehicle.plateNumber?.trim()) || Boolean(vehicle.skipPlateNumber));

      const normalizedPlate =
        vehicle?.skipPlateNumber || !vehicle?.plateNumber?.trim()
          ? null
          : String(vehicle.plateNumber).toUpperCase().trim();

      const customer = await prisma.customer.create({
        data: {
          customerType: customerType || 'INDIVIDUAL',
          name: String(name).trim(),
          phone: String(phone).trim(),
          tinNumber: tinNumber ? String(tinNumber).trim() : null,
          vatNumber: vatNumber ? String(vatNumber).trim() : null,
          withholds: Boolean(withholds),
          governmentVoucher: Boolean(governmentVoucher),
          address: address || null,
          kebele: kebele || null,
          houseNo: houseNo || null,
          vehicles: shouldCreateVehicle
            ? {
                create: {
                  plateNumber: normalizedPlate,
                  skipPlateNumber: Boolean(vehicle.skipPlateNumber),
                  make: vehicle.make || 'Toyota',
                  model: vehicle.model || '',
                  chassisNumber: vehicle.chassisNumber || '',
                  color: vehicle.color || '',
                  year: vehicle.year ? parseInt(vehicle.year, 10) : undefined,
                },
              }
            : undefined,
        },
        include: {
          vehicles: true,
        },
      });

      await prisma.auditLog.create({
        data: {
          username: user?.username || 'system',
          action: 'CREATE',
          entity: 'CUSTOMER',
          entityId: customer.id,
          details: `Registered customer ${customer.name} with vehicle ${normalizedPlate || 'Skipped'}`,
        },
      });

      return res.status(201).json(customer);
    } catch (error: any) {
      if (error.code === 'P2002') {
        return res.status(400).json({ error: 'A vehicle with that plate number already exists.' });
      }
      return res.status(500).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
