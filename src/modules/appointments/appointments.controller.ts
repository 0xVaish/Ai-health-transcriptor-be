import { Controller, Get, Post, Put, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AppointmentsService } from './appointments.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AppointmentStatus } from '@prisma/client';

@ApiTags('Appointments')
@Controller('appointments')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AppointmentsController {
  constructor(private appointmentsService: AppointmentsService) {}

  @Get()
  @ApiOperation({ summary: 'List all appointments' })
  async findAll(@Request() req, @Query('status') status?: AppointmentStatus) {
    return this.appointmentsService.findAll(req.user.userId, status);
  }

  @Get('upcoming')
  @ApiOperation({ summary: 'Get upcoming appointments' })
  async findUpcoming(@Request() req, @Query('days') days?: string) {
    return this.appointmentsService.findUpcoming(req.user.userId, days ? +days : 7);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get appointment by ID' })
  async findOne(@Param('id') id: string) {
    return this.appointmentsService.findOne(+id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new appointment' })
  async create(@Request() req, @Body() data: any) {
    return this.appointmentsService.create(req.user.userId, data);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update appointment' })
  async update(@Param('id') id: string, @Body() data: any) {
    return this.appointmentsService.update(+id, data);
  }

  @Put(':id/complete')
  @ApiOperation({ summary: 'Mark appointment as completed' })
  async complete(@Param('id') id: string) {
    return this.appointmentsService.complete(+id);
  }
}
