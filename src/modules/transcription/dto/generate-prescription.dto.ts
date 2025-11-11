import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional } from 'class-validator';

export class GeneratePrescriptionDto {
  @ApiProperty({ description: 'Consultation transcript text' })
  @IsString()
  transcript: string;

  @ApiProperty({ description: 'Patient medical history', required: false })
  @IsOptional()
  @IsString()
  patientHistory?: string;

  @ApiProperty({ description: 'Patient reported symptoms', required: false })
  @IsOptional()
  @IsString()
  symptoms?: string;

  @ApiProperty({ description: 'Additional doctor notes', required: false })
  @IsOptional()
  @IsString()
  doctorNotes?: string;
}

export class PrescriptionResponseDto {
  @ApiProperty({ description: 'Primary diagnosis' })
  diagnosis: string;

  @ApiProperty({ description: 'List of prescribed medications' })
  medications: any[];

  @ApiProperty({ description: 'Recommended tests' })
  tests: any[];

  @ApiProperty({ description: 'Dietary advice', required: false })
  dietaryAdvice?: string;

  @ApiProperty({ description: 'Lifestyle modifications', required: false })
  lifestyleModifications?: string;

  @ApiProperty({ description: 'Patient instructions' })
  instructions: string;

  @ApiProperty({ description: 'Follow-up recommendations' })
  followUp: string;

  @ApiProperty({ description: 'Additional notes', required: false })
  notes?: string;

  @ApiProperty({ description: 'Brief summary of prescription' })
  summary: string;

  @ApiProperty({ description: 'Raw AI-generated prescription text' })
  rawPrescription: string;
}

export class ProcessConsultationDto {
  @ApiProperty({ description: 'Audio file for transcription', type: 'string', format: 'binary' })
  audio: any;

  @ApiProperty({ description: 'Patient medical history', required: false })
  @IsOptional()
  @IsString()
  patientHistory?: string;

  @ApiProperty({ description: 'Patient reported symptoms', required: false })
  @IsOptional()
  @IsString()
  symptoms?: string;
}
