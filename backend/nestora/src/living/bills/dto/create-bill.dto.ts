import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsISO8601, IsNumber, IsOptional, IsPositive, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export const BILL_CATEGORIES = ['Electricity', 'Water', 'Internet', 'Rent', 'Gas', 'Other'] as const;
export const BILL_STATUSES = ['UNPAID', 'PENDING', 'PAID', 'OVERDUE'] as const;

export class CreateBillDto {
  @ApiProperty({ example: 'Internet Fiber Subscription' })
  @IsString() @MinLength(2) @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'STEG' })
  @IsOptional() @IsString() @MaxLength(100)
  provider?: string;

  @ApiProperty({ enum: BILL_CATEGORIES })
  @IsIn(BILL_CATEGORIES)
  category!: (typeof BILL_CATEGORIES)[number];

  @ApiProperty({ example: 65.5 })
  @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive()
  amount!: number;

  @ApiPropertyOptional({ example: 'December 2026' })
  @IsOptional() @IsString() @MaxLength(50)
  billingPeriod?: string;

  @ApiPropertyOptional({ example: 'Monthly' })
  @IsOptional() @IsString() @MaxLength(30)
  frequency?: string;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional() @IsISO8601()
  issueDate?: string;

  @ApiProperty({ example: '2026-12-20' })
  @IsISO8601()
  dueDate!: string;

  @ApiPropertyOptional({ example: 'user-uuid', nullable: true })
  @IsOptional() @IsUUID()
  assignedMemberId?: string | null;

  @ApiPropertyOptional({ example: 3, minimum: 0, maximum: 30 })
  @IsOptional() @IsNumber()
  reminderDaysBefore?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional() @IsBoolean()
  isRecurring?: boolean;
}

export class UpdateBillDto extends PartialType(CreateBillDto) {}

export class UpdateBillStatusDto {
  @ApiProperty({ enum: ['UNPAID', 'PENDING'] })
  @IsIn(['UNPAID', 'PENDING'])
  status!: 'UNPAID' | 'PENDING';
}

export class RecordBillPaymentDto {
  @ApiProperty({ example: 65.5 })
  @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive()
  amount!: number;

  @ApiPropertyOptional({ example: '2026-12-10T10:00:00.000Z' })
  @IsOptional() @IsISO8601()
  paidAt?: string;
}
