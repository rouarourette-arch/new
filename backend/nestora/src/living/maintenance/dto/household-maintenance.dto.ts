import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateHouseholdMaintenanceDto {
  @ApiProperty({ description: 'Maintenance Title', example: 'Leaking Sink Trap' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ description: 'Category', example: 'Plumbing' })
  @IsString()
  @IsNotEmpty()
  category: string;

  @ApiProperty({ description: 'Urgency', example: 'Medium' })
  @IsString()
  @IsNotEmpty()
  urgency: string;

  @ApiProperty({ description: 'Room / Location', example: 'Main Shared Bath' })
  @IsString()
  @IsNotEmpty()
  room: string;

  @ApiProperty({ description: 'Detailed Description', example: 'Slow drip beneath the right basin' })
  @IsString()
  @IsNotEmpty()
  description: string;
}

export class UpdateHouseholdMaintenanceDto {
  @ApiPropertyOptional({ description: 'Maintenance Title' })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ description: 'Category' })
  @IsString()
  @IsOptional()
  category?: string;

  @ApiPropertyOptional({ description: 'Urgency' })
  @IsString()
  @IsOptional()
  urgency?: string;

  @ApiPropertyOptional({ description: 'Room / Location' })
  @IsString()
  @IsOptional()
  room?: string;

  @ApiPropertyOptional({ description: 'Detailed Description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'Status', example: 'DISPATCHED' })
  @IsString()
  @IsOptional()
  status?: string;
}
