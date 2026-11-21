import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@ApiTags('Users')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get current user profile and account settings' })
  @ApiOkResponse({ description: 'User profile retrieved successfully' })
  async getProfile(@CurrentUser('id') userId: string) {
    const profile = await this.usersService.getProfile(userId);
    return { profile };
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update personal profile details' })
  @ApiOkResponse({ description: 'User profile updated successfully' })
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ) {
    const profile = await this.usersService.updateProfile(userId, dto);
    return { profile };
  }

  @Get('me/settings')
  @ApiOperation({ summary: 'Get current user preferences and notification settings' })
  @ApiOkResponse({ description: 'Account settings retrieved successfully' })
  async getSettings(@CurrentUser('id') userId: string) {
    const settings = await this.usersService.getSettings(userId);
    return { settings };
  }

  @Patch('me/settings')
  @ApiOperation({ summary: 'Update user preferences and notification settings' })
  @ApiOkResponse({ description: 'Account settings updated successfully' })
  async updateSettings(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateSettingsDto,
  ) {
    const settings = await this.usersService.updateSettings(userId, dto);
    return { settings };
  }
}

