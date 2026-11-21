import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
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
    example: 100.0,
    description: 'Percentage of ownership share (0.01 to 100)',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100)
  ownershipPercentage?: number = 100.0;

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
    example: 50.0,
    description: 'Updated percentage of ownership share (0.01 to 100)',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100)
  ownershipPercentage?: number;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'Termination date (closes active ownership)',
  })
  @IsOptional()
  @IsISO8601()
  endDate?: string;
}
