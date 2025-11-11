import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseInterceptors,
  UploadedFile,
  HttpException,
  HttpStatus,
  Logger,
  Query,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiConsumes, ApiResponse } from '@nestjs/swagger';
import { TranscriptionService, TranscriptionResult, PrescriptionResult } from './transcription.service';
// import { CreateTranscriptionDto } from './dto/create-transcription.dto';
// import { GeneratePrescriptionDto } from './dto/generate-prescription.dto';

interface GeneratePrescriptionDto {
  transcript: string;
  patientHistory?: string;
  symptoms?: string;
  doctorNotes?: string;
}

@ApiTags('transcription')
@Controller('transcription')
export class TranscriptionController {
  private readonly logger = new Logger(TranscriptionController.name);

  constructor(private readonly transcriptionService: TranscriptionService) {}

  @Post('transcribe/:appointmentId')
  @ApiOperation({ summary: 'Transcribe audio file for an appointment' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, description: 'Audio transcribed successfully' })
  @UseInterceptors(FileInterceptor('audio'))
  async transcribeAudio(
    @Param('appointmentId') appointmentId: string,
    @UploadedFile() file: any,
    @Query('language') language?: string,
    @Query('enableDiarization') enableDiarization?: string,
  ): Promise<{ success: boolean; data: TranscriptionResult }> {
    try {
      if (!file) {
        throw new HttpException('Audio file is required', HttpStatus.BAD_REQUEST);
      }

      // Validate file type
      const allowedMimeTypes = [
        'audio/mpeg',
        'audio/mp3',
        'audio/wav',
        'audio/x-wav',
        'audio/mp4',
        'audio/m4a',
        'audio/webm',
        'audio/ogg',
      ];

      if (!allowedMimeTypes.includes(file.mimetype)) {
        throw new HttpException(
          'Invalid file type. Please upload an audio file.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const result = await this.transcriptionService.transcribeAudio(
        appointmentId,
        file,
        language || 'multi',
        enableDiarization === 'true',
      );

      return {
        success: true,
        data: result,
      };
    } catch (error) {
      this.logger.error(`Transcription failed for appointment ${appointmentId}:`, error);
      throw error;
    }
  }

  @Post('prescription/:appointmentId')
  @ApiOperation({ summary: 'Generate AI prescription from transcript' })
  @ApiResponse({ status: 201, description: 'Prescription generated successfully' })
  async generatePrescription(
    @Param('appointmentId') appointmentId: string,
    @Body() generatePrescriptionDto: GeneratePrescriptionDto,
  ): Promise<{ success: boolean; data: PrescriptionResult }> {
    try {
      const result = await this.transcriptionService.generatePrescription(
        appointmentId,
        generatePrescriptionDto.transcript,
        generatePrescriptionDto.patientHistory,
        generatePrescriptionDto.symptoms,
      );

      return {
        success: true,
        data: result,
      };
    } catch (error) {
      this.logger.error(`Prescription generation failed for appointment ${appointmentId}:`, error);
      throw error;
    }
  }

  @Post('process-consultation/:appointmentId')
  @ApiOperation({ summary: 'Complete workflow: transcribe audio and generate prescription' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, description: 'Consultation processed successfully' })
  @UseInterceptors(FileInterceptor('audio'))
  async processFullConsultation(
    @Param('appointmentId') appointmentId: string,
    @UploadedFile() file: any,
    @Body() body: { patientHistory?: string; symptoms?: string },
  ): Promise<{
    success: boolean;
    data: { message: string; status: string };
  }> {
    try {
      if (!file) {
        throw new HttpException('Audio file is required', HttpStatus.BAD_REQUEST);
      }

      // Validate file type
      const allowedMimeTypes = [
        'audio/mpeg',
        'audio/mp3',
        'audio/wav',
        'audio/x-wav',
        'audio/mp4',
        'audio/m4a',
        'audio/webm',
        'audio/ogg',
      ];

      if (!allowedMimeTypes.includes(file.mimetype)) {
        throw new HttpException(
          'Invalid file type. Please upload an audio file.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const result = await this.transcriptionService.processFullConsultation(
        appointmentId,
        file,
        body.patientHistory,
        body.symptoms,
      );

      return {
        success: true,
        data: result,
      };
    } catch (error) {
      this.logger.error(`Full consultation processing failed for appointment ${appointmentId}:`, error);
      throw error;
    }
  }

  @Get(':appointmentId')
  @ApiOperation({ summary: 'Get transcription for an appointment' })
  @ApiResponse({ status: 200, description: 'Transcription retrieved successfully' })
  async getTranscription(
    @Param('appointmentId') appointmentId: string,
  ): Promise<{ success: boolean; data: TranscriptionResult | null }> {
    try {
      const result = await this.transcriptionService.getTranscriptionByAppointment(appointmentId);

      return {
        success: true,
        data: result,
      };
    } catch (error) {
      this.logger.error(`Failed to get transcription for appointment ${appointmentId}:`, error);
      throw error;
    }
  }

  @Get('health/check')
  @ApiOperation({ summary: 'Check health of transcription services' })
  @ApiResponse({ status: 200, description: 'Health check completed' })
  async healthCheck(): Promise<{
    success: boolean;
    data: { deepgramService: boolean; geminiService: boolean; timestamp: string };
  }> {
    try {
      const deepgramServiceHealth = await this.transcriptionService.checkDeepgramServiceHealth();
      const geminiServiceHealth = await this.transcriptionService.checkGeminiServiceHealth();

      return {
        success: true,
        data: {
          deepgramService: deepgramServiceHealth,
          geminiService: geminiServiceHealth,
          timestamp: new Date().toISOString(),
        },
      };
    } catch (error) {
      this.logger.error('Health check failed:', error);
      throw new HttpException('Health check failed', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Post('start-recording/:appointmentId')
  @ApiOperation({ summary: 'Start real-time recording session' })
  @ApiResponse({ status: 201, description: 'Recording session started' })
  async startRecording(
    @Param('appointmentId') appointmentId: string,
  ): Promise<{ success: boolean; data: { sessionId: string; websocketUrl: string } }> {
    try {
      // Generate session ID for WebSocket connection
      const sessionId = `session_${appointmentId}_${Date.now()}`;
      const websocketUrl = `ws://localhost:8001/ws/transcribe/${sessionId}`;

      this.logger.log(`Started recording session for appointment: ${appointmentId}`);

      return {
        success: true,
        data: {
          sessionId,
          websocketUrl,
        },
      };
    } catch (error) {
      this.logger.error(`Failed to start recording for appointment ${appointmentId}:`, error);
      throw new HttpException(
        'Failed to start recording session',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('stop-recording/:appointmentId/:sessionId')
  @ApiOperation({ summary: 'Stop real-time recording session' })
  @ApiResponse({ status: 200, description: 'Recording session stopped' })
  async stopRecording(
    @Param('appointmentId') appointmentId: string,
    @Param('sessionId') sessionId: string,
  ): Promise<{ success: boolean; message: string }> {
    try {
      this.logger.log(`Stopped recording session ${sessionId} for appointment: ${appointmentId}`);

      return {
        success: true,
        message: 'Recording session stopped successfully',
      };
    } catch (error) {
      this.logger.error(`Failed to stop recording session ${sessionId}:`, error);
      throw new HttpException(
        'Failed to stop recording session',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('download-audio/:appointmentId')
  @ApiOperation({ summary: 'Download audio file for an appointment' })
  @ApiResponse({ status: 200, description: 'Audio file downloaded successfully' })
  async downloadAudio(
    @Param('appointmentId') appointmentId: string,
    @Res() res: Response,
  ): Promise<void> {
    try {
      const audioFile = await this.transcriptionService.getAudioFile(appointmentId);
      
      if (!audioFile) {
        throw new HttpException('Audio file not found', HttpStatus.NOT_FOUND);
      }

      res.setHeader('Content-Type', audioFile.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${audioFile.filename}"`);
      res.send(audioFile.buffer);
    } catch (error) {
      this.logger.error(`Failed to download audio for appointment ${appointmentId}:`, error);
      throw error;
    }
  }
}
