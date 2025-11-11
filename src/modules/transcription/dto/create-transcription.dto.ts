import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsBoolean, IsNumber } from 'class-validator';

export class CreateTranscriptionDto {
  @ApiProperty({ description: 'Audio file for transcription', type: 'string', format: 'binary' })
  audio: any;

  @ApiProperty({ description: 'Language for transcription', default: 'multi', required: false })
  @IsOptional()
  @IsString()
  language?: string = 'multi';

  @ApiProperty({ description: 'Enable speaker diarization', default: true, required: false })
  @IsOptional()
  @IsBoolean()
  enableDiarization?: boolean = true;

  @ApiProperty({ description: 'Number of speakers (optional)', required: false })
  @IsOptional()
  @IsNumber()
  numSpeakers?: number;
}

export class TranscriptionResponseDto {
  @ApiProperty({ description: 'Unique transcription ID' })
  transcriptionId: string;

  @ApiProperty({ description: 'Full transcript text' })
  fullTranscript: string;

  @ApiProperty({ description: 'Detected or specified language' })
  language: string;

  @ApiProperty({ description: 'Confidence score of transcription' })
  confidence: number;

  @ApiProperty({ description: 'Duration of audio in seconds', required: false })
  durationSeconds?: number;

  @ApiProperty({ description: 'Speaker identification data', required: false })
  speakerData?: any;

  @ApiProperty({ description: 'Utterances with speaker information', required: false })
  utterances?: any;

  @ApiProperty({ description: 'Processing time in seconds', required: false })
  processingTime?: number;
}
