import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { AppointmentStatus } from '@prisma/client';

@Injectable()
export class AppointmentsService {
  constructor(private prisma: PrismaService) {}

  async findAll(doctorId: number, status?: AppointmentStatus) {
    const where: any = { doctorId };
    if (status) {
      where.status = status;
    }

    return this.prisma.appointment.findMany({
      where,
      include: {
        patient: {
          select: {
            id: true,
            patientId: true,
            fullName: true,
            phone: true,
            email: true,
          },
        },
        doctor: {
          select: {
            id: true,
            fullName: true,
            specialization: true,
          },
        },
        transcription: true,
        prescription: true,
      },
      orderBy: { scheduledAt: 'desc' },
    });
  }

  async findUpcoming(doctorId: number, days: number = 7) {
    const now = new Date();
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + days);

    return this.prisma.appointment.findMany({
      where: {
        doctorId,
        scheduledAt: {
          gte: now,
          lte: futureDate,
        },
        status: {
          in: [AppointmentStatus.SCHEDULED, AppointmentStatus.IN_PROGRESS],
        },
      },
      include: {
        patient: {
          select: {
            id: true,
            patientId: true,
            fullName: true,
            phone: true,
          },
        },
      },
      orderBy: { scheduledAt: 'asc' },
    });
  }

  async findOne(id: number) {
    return this.prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: true,
        doctor: {
          select: {
            id: true,
            fullName: true,
            specialization: true,
          },
        },
        transcription: true,
        prescription: true,
      },
    });
  }

  async create(doctorId: number, data: any) {
    // Generate a unique appointment ID with retry logic
    let appointmentId: string;
    let attempts = 0;
    const maxAttempts = 5;

    do {
      const count = await this.prisma.appointment.count();
      const timestamp = Date.now().toString().slice(-4);
      const random = Math.floor(Math.random() * 100).toString().padStart(2, '0');
      appointmentId = `APT${String(count + 1).padStart(3, '0')}${timestamp}${random}`;
      
      // Check if this ID already exists
      const existing = await this.prisma.appointment.findUnique({
        where: { appointmentId },
      });
      
      if (!existing) break;
      attempts++;
    } while (attempts < maxAttempts);

    if (attempts >= maxAttempts) {
      throw new Error('Failed to generate unique appointment ID');
    }

    const { type, ...restData } = data;

    // Convert scheduledAt string to proper Date object if provided
    const processedData = { ...restData };
    if (processedData.scheduledAt && typeof processedData.scheduledAt === 'string') {
      processedData.scheduledAt = new Date(processedData.scheduledAt);
    }
    if (processedData.completedAt && typeof processedData.completedAt === 'string') {
      processedData.completedAt = new Date(processedData.completedAt);
    }

    return this.prisma.appointment.create({
      data: {
        ...processedData,
        patientId: parseInt(data.patientId),
        appointmentType: type || 'consultation',
        appointmentId,
        doctorId,
      },
      include: {
        patient: true,
      },
    });
  }

  async update(id: number, data: any) {
    // Convert DateTime strings to proper Date objects if provided
    const processedData = { ...data };
    if (processedData.scheduledAt && typeof processedData.scheduledAt === 'string') {
      processedData.scheduledAt = new Date(processedData.scheduledAt);
    }
    if (processedData.completedAt && typeof processedData.completedAt === 'string') {
      processedData.completedAt = new Date(processedData.completedAt);
    }

    return this.prisma.appointment.update({
      where: { id },
      data: processedData,
      include: {
        patient: true,
      },
    });
  }

  async complete(id: number) {
    return this.prisma.appointment.update({
      where: { id },
      data: {
        status: AppointmentStatus.COMPLETED,
        completedAt: new Date(),
      },
    });
  }
}
