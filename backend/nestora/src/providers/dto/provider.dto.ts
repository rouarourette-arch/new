import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

const CATEGORIES = ['PLUMBING', 'ELECTRICAL', 'ELEVATOR', 'CLEANING', 'SECURITY', 'HVAC', 'GENERAL'];

export class ProviderProfileDto {
  @ApiProperty({ example: 'Atlas Maintenance' })
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(100)
  displayName!: string;

  @ApiPropertyOptional({ example: 'Atlas Maintenance SARL' })
  @IsOptional() @IsString() @MaxLength(100)
  companyName?: string;

  @ApiProperty({ example: 'Alex Martin' })
  @IsString() @IsNotEmpty() @MaxLength(100)
  contactName!: string;

  @ApiProperty({ example: '+33123456789' })
  @IsString() @IsNotEmpty() @MaxLength(40)
  phone!: string;

  @ApiProperty({ type: [String], enum: CATEGORIES, example: ['PLUMBING'] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(7) @ArrayUnique() @IsIn(CATEGORIES, { each: true })
  serviceCategories!: string[];

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional() @IsString() @MaxLength(1000)
  description?: string;
}

export class ProviderAssignmentRequestDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional() @IsString() @MaxLength(1000)
  requestMessage?: string;
}

export class ProviderAssignmentDecisionDto {
  @ApiPropertyOptional({ maxLength: 1000, description: 'Required when rejecting.' })
  @IsOptional() @IsString() @MaxLength(1000)
  rejectionReason?: string;
}
