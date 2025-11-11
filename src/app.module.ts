import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './common/prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
// import { DoctorsModule } from './modules/doctors/doctors.module'; // TODO: Implement
import { PatientsModule } from './modules/patients/patients.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
// import { PrescriptionsModule } from './modules/prescriptions/prescriptions.module'; // TODO: Implement
import { TranscriptionModule } from './modules/transcription/transcription.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    AuthModule,
    // DoctorsModule, // TODO: Implement
    PatientsModule,
    AppointmentsModule,
    // PrescriptionsModule, // TODO: Implement
    TranscriptionModule,
    AnalyticsModule,
  ],
})
export class AppModule {}
