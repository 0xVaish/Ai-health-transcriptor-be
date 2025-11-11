import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';

@Injectable()
export class PatientsService {
  constructor(private prisma: PrismaService) {}

  async findAll(doctorId: number, search?: string) {
    const where = search
      ? {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' as const } },
            { phone: { contains: search } },
            { patientId: { contains: search } },
          ],
        }
      : {};

    return this.prisma.patient.findMany({
      where,
      include: {
        appointments: {
          orderBy: { scheduledAt: 'desc' },
          take: 1, // Get the most recent appointment
          select: {
            id: true,
            appointmentId: true,
            scheduledAt: true,
            status: true,
            appointmentType: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: number) {
    return this.prisma.patient.findUnique({
      where: { id },
      include: {
        appointments: {
          orderBy: { scheduledAt: 'desc' },
          take: 10,
          include: {
            doctor: {
              select: {
                fullName: true,
                specialization: true,
              },
            },
            transcription: true,
            prescription: true,
          },
        },
        prescriptions: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });
  }

  async create(data: any) {
    const count = await this.prisma.patient.count();
    const patientId = `PAT${String(count + 1).padStart(6, '0')}`;

    // Convert dateOfBirth string to proper Date object if provided
    const processedData = { ...data };
    if (processedData.dateOfBirth && typeof processedData.dateOfBirth === 'string' && processedData.dateOfBirth.trim() !== '') {
      // Convert YYYY-MM-DD string to Date object
      processedData.dateOfBirth = new Date(processedData.dateOfBirth + 'T00:00:00.000Z');
    } else if (processedData.dateOfBirth === '' || processedData.dateOfBirth === null) {
      // Remove empty or null dateOfBirth to let Prisma handle it as optional
      delete processedData.dateOfBirth;
    }

    return this.prisma.patient.create({
      data: {
        ...processedData,
        patientId,
      },
    });
  }

  async update(id: number, data: any) {
    // Convert dateOfBirth string to proper Date object if provided
    const processedData = { ...data };
    if (processedData.dateOfBirth && typeof processedData.dateOfBirth === 'string' && processedData.dateOfBirth.trim() !== '') {
      // Convert YYYY-MM-DD string to Date object
      processedData.dateOfBirth = new Date(processedData.dateOfBirth + 'T00:00:00.000Z');
    } else if (processedData.dateOfBirth === '' || processedData.dateOfBirth === null) {
      // Remove empty or null dateOfBirth to let Prisma handle it as optional
      delete processedData.dateOfBirth;
    }

    return this.prisma.patient.update({
      where: { id },
      data: processedData,
    });
  }
}
