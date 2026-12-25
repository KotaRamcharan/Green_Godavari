import 'dotenv/config';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const ownerEmail = 'owner@greengodavari.com';
  const staffEmail = 'staff@greengodavari.com';

  // Ensure demo business exists
  let business = await prisma.business.findFirst({ where: { email: ownerEmail } });
  if (!business) {
    business = await prisma.business.create({
      data: {
        name: 'Green Godavari Foods & Agro',
        legalName: 'Green Godavari Foods & Agro Pvt Ltd',
        address: 'Main Road, Morampudi',
        city: 'Rajahmundry',
        state: 'Andhra Pradesh',
        pincode: '533107',
        phone: '9000000001',
        email: ownerEmail,
        currency: 'INR',
        timezone: 'Asia/Kolkata',
      },
    });
  }

  let headBranch = await prisma.branch.findFirst({ where: { businessId: business.id, isHead: true } });
  if (!headBranch) {
    headBranch = await prisma.branch.create({
      data: {
        businessId: business.id,
        name: 'Head Office — Rajahmundry',
        address: 'Main Road, Morampudi, Rajahmundry',
        phone: '9000000001',
        isHead: true,
      },
    });
  }

  // Clear any legacy seeded departments so staff/business do not carry departments
  await prisma.user.updateMany({
    where: { businessId: business.id, departmentId: { not: null } },
    data: { departmentId: null },
  });
  await prisma.department.deleteMany({ where: { businessId: business.id } });

  // Demo Owner Account (read password from gitignored .env or generate random local secret)
  const ownerPasswordPlain = process.env.DEMO_OWNER_PASSWORD?.trim() || `${crypto.randomBytes(8).toString('base64url')}!1A`;
  const ownerPasswordHash = await bcrypt.hash(ownerPasswordPlain, 12);
  const owner = await prisma.user.upsert({
    where: { email: ownerEmail },
    update: { isActive: true, role: 'OWNER', businessId: business.id, passwordHash: ownerPasswordHash },
    create: {
      businessId: business.id,
      branchId: headBranch.id,
      email: ownerEmail,
      phone: '9000000001',
      passwordHash: ownerPasswordHash,
      role: 'OWNER',
      firstName: 'Ram',
      lastName: 'Charan',
      designation: 'Managing Director',
      employeeCode: 'GG-OWN-01',
      baseSalary: 0,
      isActive: true,
    },
  });

  // Demo Staff Accounts
  const staffPasswordPlain = process.env.DEMO_STAFF_PASSWORD?.trim() || `${crypto.randomBytes(8).toString('base64url')}!1A`;
  const staffPasswordHash = await bcrypt.hash(staffPasswordPlain, 12);
  const demoStaff = [
    {
      email: staffEmail,
      phone: '9876543210',
      firstName: 'Ravi',
      lastName: 'Kumar',
      designation: 'Delivery Lead',
      employeeCode: 'GG-STF-01',
      assignedVehicle: 'AP-05-TG-4421',
      baseSalary: 15600,
      permissions: ['ledger', 'customers', 'attendance'],
    },
    {
      email: 'ramesh@greengodavari.com',
      phone: '9876543211',
      firstName: 'Ramesh',
      lastName: 'Reddy',
      designation: 'Kitchen Supervisor',
      employeeCode: 'GG-STF-02',
      assignedVehicle: null,
      baseSalary: 18200,
      permissions: ['ledger', 'customers', 'attendance'],
    },
    {
      email: 'suresh@greengodavari.com',
      phone: '9876543212',
      firstName: 'Suresh',
      lastName: 'Babu',
      designation: 'Warehouse Assistant',
      employeeCode: 'GG-STF-03',
      assignedVehicle: 'AP-05-TG-1190',
      baseSalary: 14300,
      permissions: ['customers', 'attendance', 'inventory'],
    },
  ];

  const createdStaff: { id: string; email: string }[] = [];
  for (const s of demoStaff) {
    const user = await prisma.user.upsert({
      where: { email: s.email },
      update: { isActive: true, businessId: business.id, departmentId: null, permissions: s.permissions },
      create: {
        businessId: business.id,
        branchId: headBranch.id,
        email: s.email,
        phone: s.phone,
        passwordHash: staffPasswordHash,
        role: 'STAFF',
        firstName: s.firstName,
        lastName: s.lastName,
        designation: s.designation,
        employeeCode: s.employeeCode,
        assignedVehicle: s.assignedVehicle,
        baseSalary: s.baseSalary,
        permissions: s.permissions,
        joiningDate: new Date('2026-01-15'),
        isActive: true,
      },
    });
    createdStaff.push({ id: user.id, email: user.email });
  }

  // Seed sample Customers, Ledger Entries, Expenses, Inventory, Attendance, Invoice if empty
  const customerCount = await prisma.customer.count({ where: { businessId: business.id } });
  if (customerCount === 0) {
    const c1 = await prisma.customer.create({
      data: {
        businessId: business.id,
        name: 'Hotel Grand Godavari',
        phone: '9848011223',
        address: 'Morampudi, Rajahmundry',
        notes: 'HOTELS',
        balance: 14500,
      },
    });
    const c2 = await prisma.customer.create({
      data: {
        businessId: business.id,
        name: 'Sri Sai Tiffins & Mess',
        phone: '9848022334',
        address: 'Danavaipeta, Rajahmundry',
        notes: 'HOTELS',
        balance: 6200,
      },
    });
    const c3 = await prisma.customer.create({
      data: {
        businessId: business.id,
        name: 'Lakshmi Kirana & General',
        phone: '9848033445',
        address: 'Kakinada Road, Dowleswaram',
        notes: 'SHOP',
        balance: 8800,
      },
    });

    const today = new Date();
    await prisma.ledgerEntry.createMany({
      data: [
        {
          businessId: business.id,
          branchId: headBranch.id,
          customerId: c1.id,
          type: 'CREDIT',
          amount: 14500,
          balance: 14500,
          description: 'Daily Puri & Parota supply settlement',
          date: today,
        },
        {
          businessId: business.id,
          branchId: headBranch.id,
          customerId: c2.id,
          type: 'CREDIT',
          amount: 6200,
          balance: 6200,
          description: 'Chapathi bulk order payment',
          date: today,
        },
        {
          businessId: business.id,
          branchId: headBranch.id,
          customerId: c3.id,
          type: 'CREDIT',
          amount: 8800,
          balance: 8800,
          description: 'Retail pack supply received',
          date: today,
        },
      ],
    });

    await prisma.expense.createMany({
      data: [
        {
          businessId: business.id,
          category: 'UTILITIES',
          amount: 4200,
          description: 'Kitchen commercial gas & electricity',
          date: today,
          addedById: owner.id,
        },
        {
          businessId: business.id,
          category: 'TRAVEL',
          amount: 3100,
          description: 'Delivery van diesel & toll',
          date: today,
          addedById: owner.id,
        },
      ],
    });

    const existingInvCount = await prisma.inventoryItem.count({ where: { businessId: business.id } });
    if (existingInvCount === 0) {
      await prisma.inventoryItem.createMany({
        data: [
          {
            businessId: business.id,
            branchId: headBranch.id,
            name: 'Wheat Flour (Atta)',
            category: 'Raw Material',
            unit: 'kg',
            quantity: 120,
            lowStockThreshold: 25,
            costPrice: 42,
          },
          {
            businessId: business.id,
            branchId: headBranch.id,
            name: 'Refined Cooking Oil',
            category: 'Raw Material',
            unit: 'ltr',
            quantity: 8,
            lowStockThreshold: 15,
            costPrice: 135,
          },
          {
            businessId: business.id,
            branchId: headBranch.id,
            name: 'Food Grade Packing Boxes',
            category: 'Packaging',
            unit: 'pcs',
            quantity: 6,
            lowStockThreshold: 20,
            costPrice: 18,
          },
        ],
      });
    }

    await prisma.invoice.create({
      data: {
        invoiceNumber: `INV-${today.getFullYear()}-00001`,
        businessId: business.id,
        customerId: c1.id,
        status: 'SENT',
        subtotal: 5400,
        discountAmount: 0,
        totalAmount: 5400,
        paidAmount: 0,
        notes: 'Weekly hotel supply invoice',
        lineItems: {
          create: [
            { description: 'Parota Packs (100 pcs)', quantity: 10, unit: 'pack', rate: 300, amount: 3000 },
            { description: 'Chapathi Packs (80 pcs)', quantity: 10, unit: 'pack', rate: 240, amount: 2400 },
          ],
        },
      },
    });

    const attDate = new Date();
    attDate.setHours(0, 0, 0, 0);
    for (let i = 0; i < createdStaff.length; i++) {
      await prisma.attendance.upsert({
        where: { staffId_date: { staffId: createdStaff[i].id, date: attDate } },
        update: {},
        create: {
          staffId: createdStaff[i].id,
          date: attDate,
          method: 'MANUAL',
          status: i < 2 ? 'PRESENT' : 'HALF_DAY',
          checkIn: new Date(),
          notes: 'Demo seed attendance',
        },
      });
    }

    await prisma.leaveRequest.create({
      data: {
        staffId: createdStaff[1].id,
        leaveType: 'CASUAL',
        startDate: attDate,
        endDate: attDate,
        days: 1,
        reason: 'Family function',
        status: 'PENDING',
      },
    });
  }

  console.log('Seed completed successfully.');
  console.log(`Demo Owner seeded -> ${ownerEmail} (${process.env.DEMO_OWNER_PASSWORD ? 'password loaded from .env' : 'generated random password'})`);
  console.log(`Demo Staff seeded -> ${staffEmail} / 9876543210 (${process.env.DEMO_STAFF_PASSWORD ? 'password loaded from .env' : 'generated random password'})`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
