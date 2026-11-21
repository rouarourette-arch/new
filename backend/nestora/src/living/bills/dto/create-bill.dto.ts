import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateBillDto {
  @ApiProperty({
    example: 'Internet Fiber Subscription',
    description: 'Name of the recurring or one-off household utility bill',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty({
    example: 65.5,
    description: 'Amount of the bill',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @ApiProperty({
    example: '2026-11-20',
    description: 'Due date for bill payment (YYYY-MM-DD)',
  })
  @IsISO8601()
  dueDate!: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether this bill recurs periodically',
  })
  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean = false;

  @ApiPropertyOptional({
    example: 'PENDING',
    description: 'Status of the bill: PENDING, PAID, OVERDUE',
  })
  @IsOptional()
  @IsString()
  status?: string = 'PENDING';
}

export class UpdateBillDto {
  @ApiPropertyOptional({ example: 'Internet Fiber 100M' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ example: 70.0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount?: number;

  @ApiPropertyOptional({ example: '2026-11-25' })
  @IsOptional()
  @IsISO8601()
  dueDate?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @ApiPropertyOptional({ example: 'PAID' })
  @IsOptional()
  @IsString()
  status?: string;
}

