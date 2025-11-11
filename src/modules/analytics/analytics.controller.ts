import { Controller, Get, Query, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Analytics')
@Controller('analytics')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AnalyticsController {
  constructor(private analyticsService: AnalyticsService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Get analytics summary' })
  async getSummary(@Request() req) {
    return this.analyticsService.getSummary(req.user.userId);
  }

  @Get('daily-consultations')
  @ApiOperation({ summary: 'Get daily consultations stats' })
  async getDailyConsultations(@Request() req, @Query('days') days?: string) {
    return this.analyticsService.getDailyConsultations(req.user.userId, days ? +days : 30);
  }
}
