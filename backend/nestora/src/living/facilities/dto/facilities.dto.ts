import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateFacilityDto {
  @ApiProperty({ description: 'Facility Name', example: 'Shared Kitchen & Dining' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ description: 'Description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ description: 'Location in house', example: 'Ground Floor, North Wing' })
  @IsString()
  @IsNotEmpty()
  location: string;

  @ApiPropertyOptional({ description: 'Operating Hours', example: '06:00 – 23:00' })
  @IsString()
  @IsOptional()
  hours?: string;

  @ApiPropertyOptional({ description: 'Available Equipment', example: 'Induction Cooktop, Dishwasher, Microwave' })
  @IsString()
  @IsOptional()
  equipment?: string;

  @ApiPropertyOptional({ description: 'House Etiquette Guidelines' })
  @IsString()
  @IsOptional()
  guidelines?: string;

  @ApiPropertyOptional({ description: 'Status', example: 'AVAILABLE' })
  @IsString()
  @IsOptional()
  status?: string;
}

export class UpdateFacilityDto {
  @ApiPropertyOptional({ description: 'Facility Name' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ description: 'Description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'Location' })
  @IsString()
  @IsOptional()
  location?: string;

  @ApiPropertyOptional({ description: 'Operating Hours' })
  @IsString()
  @IsOptional()
  hours?: string;

  @ApiPropertyOptional({ description: 'Equipment' })
  @IsString()
  @IsOptional()
  equipment?: string;

  @ApiPropertyOptional({ description: 'House Etiquette Guidelines' })
  @IsString()
  @IsOptional()
  guidelines?: string;

  @ApiPropertyOptional({ description: 'Status' })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ description: 'Active Status' })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class CreateInspectionDto {
  @ApiProperty({ description: 'Status', example: 'PASSED' })
  @IsString()
  @IsIn(['PASSED', 'ATTENTION_NEEDED', 'FAILED'])
  @IsNotEmpty()
  status: string; // 'PASSED' | 'ATTENTION_NEEDED' | 'FAILED'

  @ApiPropertyOptional({ description: 'Inspection Notes' })
  @IsString()
  @IsOptional()
  notes?: string;
}

export class ReportIssueDto {
  @ApiProperty({ description: 'Issue Title', example: 'Dishwasher error code E15' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ description: 'Description', example: 'Water leakage detected under the dishwasher base' })
  @IsString()
  @IsNotEmpty()
  description: string;
}

export class CreateReservationDto {
  @ApiProperty({ description: 'Reservation Title / Purpose', example: 'Roommate Dinner Prep' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ description: 'Start Date & Time', example: '2026-12-01T18:00:00Z' })
  @IsDateString()
  @IsNotEmpty()
  startTime: string;

  @ApiProperty({ description: 'End Date & Time', example: '2026-12-01T20:00:00Z' })
  @IsDateString()
  @IsNotEmpty()
  endTime: string;

  @ApiPropertyOptional({ description: 'Reservation Notes' })
  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateReservationDto {
  @ApiPropertyOptional({ description: 'Reservation Title / Purpose' })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ description: 'Start Date & Time' })
  @IsDateString()
  @IsOptional()
  startTime?: string;

  @ApiPropertyOptional({ description: 'End Date & Time' })
  @IsDateString()
  @IsOptional()
  endTime?: string;

  @ApiPropertyOptional({ description: 'Status', example: 'CANCELLED' })
  @IsString()
  @IsIn(['CANCELLED'])
  @IsOptional()
  status?: 'CANCELLED';

  @ApiPropertyOptional({ description: 'Reservation Notes' })
  @IsString()
  @IsOptional()
  notes?: string;
}
