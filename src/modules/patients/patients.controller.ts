import { Controller, Get, Post, Put, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PatientsService } from './patients.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Patients')
@Controller('patients')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PatientsController {
  constructor(private patientsService: PatientsService) {}

  @Get()
  @ApiOperation({ summary: 'List all patients' })
  async findAll(@Request() req, @Query('search') search?: string) {
    return this.patientsService.findAll(req.user.userId, search);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get patient by ID' })
  async findOne(@Param('id') id: string) {
    return this.patientsService.findOne(+id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new patient' })
  async create(@Body() data: any) {
    return this.patientsService.create(data);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update patient' })
  async update(@Param('id') id: string, @Body() data: any) {
    return this.patientsService.update(+id, data);
  }
}
