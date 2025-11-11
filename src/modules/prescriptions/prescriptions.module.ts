import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
// import { PrescriptionsService } from './prescriptions.service'; // TODO: Implement
// import { PrescriptionsController } from './prescriptions.controller'; // TODO: Implement

@Module({
  imports: [HttpModule],
  providers: [],
  controllers: [],
})
export class PrescriptionsModule {}
