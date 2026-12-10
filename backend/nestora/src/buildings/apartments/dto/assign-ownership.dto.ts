import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsUUID,
} from 'class-validator';

export class AssignOwnershipDto {
  @ApiProperty({
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    description: 'User ID of the property owner',
  })
  @IsUUID()
  @IsNotEmpty()
  userId!: string;

  @ApiPropertyOptional({
    example: '2026-01-01',
    description: 'Date ownership began (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsISO8601()
  startDate?: string;

  @ApiPropertyOptional({
    example: '2030-12-31',
    description: 'Optional date ownership terminated (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsISO8601()
  endDate?: string;
}

export class UpdateOwnershipDto {
  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'Termination date (closes active ownership)',
  })
  @IsOptional()
  @IsISO8601()
  endDate?: string;
}
