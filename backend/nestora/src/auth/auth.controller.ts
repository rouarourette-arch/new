
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { ValidatePasswordResetTokenDto } from './dto/validate-password-reset-token.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

const SESSION_COOKIE_NAME = 'nestora_session';
const SESSION_MAX_AGE = 24 * 60 * 60 * 1000;

@Controller('auth')
@ApiTags('Authentication')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private getCookieOptions() {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      maxAge: SESSION_MAX_AGE,
      path: '/',
    };
  }

  private getClearCookieOptions() {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      path: '/',
    };
  }

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Register a new user account',
  })
  @ApiCreatedResponse({
    description: 'User registered successfully',
  })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.register(dto);

    response.cookie(
      SESSION_COOKIE_NAME,
      result.accessToken,
      this.getCookieOptions(),
    );

    return {
      user: result.user,
      accessToken: result.accessToken,
    };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Authenticate user and start a session',
  })
  @ApiOkResponse({
    description: 'User authenticated successfully',
  })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(dto);

    response.cookie(
      SESSION_COOKIE_NAME,
      result.accessToken,
      this.getCookieOptions(),
    );

    return {
      user: result.user,
      accessToken: result.accessToken,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Terminate the current user session',
  })
  @ApiOkResponse({
    description: 'Logged out successfully',
  })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const cookieToken = request.cookies?.[SESSION_COOKIE_NAME];

    const rawAuth = request.headers.authorization;
    const authorization = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;

    const bearerMatch =
      typeof authorization === 'string'
        ? authorization.match(/^Bearer\s+(.+)$/i)
        : null;

    const token =
      typeof cookieToken === 'string' && cookieToken.trim()
        ? cookieToken.trim()
        : bearerMatch?.[1]?.trim();

    await this.authService.logout(token);

    response.clearCookie(
      SESSION_COOKIE_NAME,
      this.getClearCookieOptions(),
    );

    return {
      message: 'Logged out successfully',
    };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get the current authenticated user profile',
  })
  @ApiOkResponse({
    description: 'Current authenticated user profile',
  })
  getMe(@CurrentUser() user: unknown) {
    return {
      user,
    };
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Request a password reset link',
  })
  @ApiOkResponse({
    description: 'Generic response regardless of email existence',
  })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Get('dev/password-reset-link')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retrieve a locally generated password reset URL in development only' })
  @ApiOkResponse({ description: 'Development reset URL; unavailable outside development.' })
  async getDevelopmentPasswordResetUrl(@Query('email') email = '') {
    if (process.env.NODE_ENV !== 'development') throw new NotFoundException();
    const url = await this.authService.getDevelopmentPasswordResetUrl(email);
    if (!url) throw new NotFoundException('No development reset URL is available. Request a new link.');
    return { url };
  }

  @Post('reset-password/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate a password reset token without consuming it' })
  @ApiOkResponse({ description: 'Returns whether the reset token is currently valid.' })
  async validatePasswordResetToken(@Body() dto: ValidatePasswordResetTokenDto) {
    return this.authService.validatePasswordResetToken(dto);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reset account password with reset token',
  })
  @ApiOkResponse({
    description: 'Password has been reset successfully',
  })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.resetPassword(dto);

    response.clearCookie(
      SESSION_COOKIE_NAME,
      this.getClearCookieOptions(),
    );

    return result;
  }

  @Patch('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Change account password for authenticated user',
  })
  @ApiOkResponse({
    description: 'Password changed successfully',
  })
  async changePassword(
    @CurrentUser('id') userId: string,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.changePassword(userId, dto);

    response.clearCookie(
      SESSION_COOKIE_NAME,
      this.getClearCookieOptions(),
    );

    return result;
  }
}
