import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { RemindersService } from './reminders.service.js';
import { CreateReminderDto, UpdateReminderDto } from './dto/create-reminder.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RemindersAccessGuard } from './reminders-access.guard.js';

@ApiTags('Living - Reminders')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard, RemindersAccessGuard)
@Controller('households/:workspaceId/reminders')
export class RemindersController {
  constructor(private readonly remindersService: RemindersService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('reminders:manage')
  @ApiOperation({ summary: 'Create household reminder' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Reminder created successfully' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateReminderDto,
  ) {
    const reminder = await this.remindersService.create(
      workspaceId,
      userId,
      dto,
    );
    return { reminder };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List household reminders' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Reminders retrieved successfully' })
  async findAll(@Param('workspaceId') workspaceId: string) {
    const reminders = await this.remindersService.findAll(workspaceId);
    return { reminders };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('reminders:manage')
  @ApiOperation({ summary: 'Update reminder or mark complete' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Reminder ID' })
  @ApiOkResponse({ description: 'Reminder updated' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateReminderDto,
  ) {
    const reminder = await this.remindersService.update(
      workspaceId,
      id,
      userId,
      dto,
    );
    return { reminder };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('reminders:manage')
  @ApiOperation({ summary: 'Delete reminder' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Reminder ID' })
  @ApiOkResponse({ description: 'Reminder deleted' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.remindersService.delete(workspaceId, id, userId);
  }
}

