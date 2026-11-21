import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CalendarService } from './calendar.service.js';
import { CreateCalendarEventDto, UpdateCalendarEventDto } from './dto/create-calendar-event.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Shared Calendar')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('households/:workspaceId/calendar-events')
export class CalendarController {
  constructor(private readonly calendarService: CalendarService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('calendar:manage')
  @ApiOperation({ summary: 'Create a shared household calendar event' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Calendar event created successfully' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateCalendarEventDto,
  ) {
    const event = await this.calendarService.create(workspaceId, userId, dto);
    return { event };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List calendar events with date range filtering' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiOkResponse({ description: 'Calendar events retrieved' })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const events = await this.calendarService.findAll(workspaceId, {
      fromDate,
      toDate,
    });
    return { events };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('calendar:manage')
  @ApiOperation({ summary: 'Update calendar event details' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Event ID' })
  @ApiOkResponse({ description: 'Event updated' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateCalendarEventDto,
  ) {
    const event = await this.calendarService.update(
      workspaceId,
      id,
      userId,
      dto,
    );
    return { event };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('calendar:manage')
  @ApiOperation({ summary: 'Delete calendar event' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Event ID' })
  @ApiOkResponse({ description: 'Event deleted' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.calendarService.delete(workspaceId, id, userId);
  }
}

