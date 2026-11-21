import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RecordPaymentDto {
  @ApiProperty({ description: 'Payment amount', example: 120.0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;

  @ApiProperty({ description: 'Date payment was made', example: '2026-03-10' })
  @IsDateString()
  paymentDate: string;

  @ApiProperty({
    description: 'Payment method (e.g., BANK_TRANSFER, CASH, CHECK, ONLINE)',
    example: 'BANK_TRANSFER',
  })
  @IsString()
  @IsNotEmpty()
  method: string;

  @ApiPropertyOptional({
    description: 'URL or reference to receipt/proof of payment',
    example: 'https://storage.nestora.app/receipts/proof-123.pdf',
  })
  @IsOptional()
  @IsString()
  proofUrl?: string;
}

