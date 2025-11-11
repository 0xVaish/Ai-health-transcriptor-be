import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { AppointmentStatus } from '@prisma/client';

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  async getSummary(doctorId: number) {
    const [totalPatients, totalAppointments, completedAppointments, totalPrescriptions] =
      await Promise.all([
        this.prisma.patient.count(),
        this.prisma.appointment.count({ where: { doctorId } }),
        this.prisma.appointment.count({
          where: { doctorId, status: AppointmentStatus.COMPLETED },
        }),
        this.prisma.prescription.count({ where: { doctorId } }),
      ]);

    return {
      totalPatients,
      totalAppointments,
      completedAppointments,
      totalPrescriptions,
    };
  }

  async getDailyConsultations(doctorId: number, days: number = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const appointments = await this.prisma.appointment.findMany({
      where: {
        doctorId,
        completedAt: { gte: startDate },
        status: AppointmentStatus.COMPLETED,
      },
      select: {
        completedAt: true,
      },
    });

    // Group by date
    const grouped = appointments.reduce((acc, apt) => {
      const date = apt.completedAt.toISOString().split('T')[0];
      acc[date] = (acc[date] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(grouped).map(([date, count]) => ({
      date,
      count,
    }));
  }
}
