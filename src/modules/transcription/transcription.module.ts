import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { TranscriptionService } from './transcription.service';
import { TranscriptionController } from './transcription.controller';
import { PrismaService } from '../../common/prisma/prisma.service';

@Module({
  imports: [HttpModule, ConfigModule],
  providers: [TranscriptionService, PrismaService],
  controllers: [TranscriptionController],
  exports: [TranscriptionService],
})
export class TranscriptionModule {}
