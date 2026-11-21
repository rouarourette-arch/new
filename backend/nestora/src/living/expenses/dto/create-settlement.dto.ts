import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateSettlementDto {
  @ApiProperty({
    example: 25.0,
    description: 'Amount being paid/settled towards this debt',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @ApiProperty({
    example: 'CASH',
    description: 'Payment method (e.g., CASH, BANK_TRANSFER, D17, APP)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  method!: string;

  @ApiPropertyOptional({
    example: '2026-11-05',
    description: 'Date the settlement was executed (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsISO8601()
  settlementDate?: string;

  @ApiPropertyOptional({
    example: 'Handed 25 TND in cash at the apartment',
    description: 'Optional note or receipt reference',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

