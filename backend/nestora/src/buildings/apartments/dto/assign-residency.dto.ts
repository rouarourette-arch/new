import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsUUID,
} from 'class-validator';

export class AssignResidencyDto {
  @ApiProperty({
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    description: 'User ID of the resident / tenant occupying the apartment',
  })
  @IsUUID()
  @IsNotEmpty()
  userId!: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether this is the primary resident contact for the apartment',
  })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean = true;

  @ApiPropertyOptional({
    example: '2026-01-01',
    description: 'Date residency began (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsISO8601()
  startDate?: string;

  @ApiPropertyOptional({
    example: '2027-01-01',
    description: 'Optional date residency ends (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsISO8601()
  endDate?: string;
}

export class UpdateResidencyDto {
  @ApiPropertyOptional({
    example: true,
    description: 'Whether this is the primary resident contact for the apartment',
  })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @ApiPropertyOptional({
    example: '2027-01-01T00:00:00.000Z',
    description: 'Date residency ended (pass null or ISO date)',
  })
  @IsOptional()
  @IsISO8601()
  endDate?: string | null;
}

