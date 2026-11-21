import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateGuestEntryDto {
  @ApiProperty({ description: 'Guest Full Name', example: 'Sarah Connor' })
  @IsString()
  @IsNotEmpty()
  guestName: string;

  @ApiProperty({ description: 'Arrival Date & Time', example: '2026-12-01T14:00:00Z' })
  @IsDateString()
  @IsNotEmpty()
  arrivalDate: string;

  @ApiProperty({ description: 'Departure Date & Time', example: '2026-12-03T11:00:00Z' })
  @IsDateString()
  @IsNotEmpty()
  departureDate: string;

  @ApiPropertyOptional({ description: 'Visit Notes / Reason', example: 'Visiting for weekend conference' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ description: 'Status', example: 'EXPECTED' })
  @IsString()
  @IsOptional()
  status?: string;
}

export class UpdateGuestEntryDto {
  @ApiPropertyOptional({ description: 'Guest Full Name' })
  @IsString()
  @IsOptional()
  guestName?: string;

  @ApiPropertyOptional({ description: 'Arrival Date & Time' })
  @IsDateString()
  @IsOptional()
  arrivalDate?: string;

  @ApiPropertyOptional({ description: 'Departure Date & Time' })
  @IsDateString()
  @IsOptional()
  departureDate?: string;

  @ApiPropertyOptional({ description: 'Visit Notes / Reason' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ description: 'Status', example: 'CHECKED_IN' })
  @IsString()
  @IsOptional()
  status?: string;
}
