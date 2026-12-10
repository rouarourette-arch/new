import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsDateString, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export const BUILDING_DOCUMENT_CATEGORIES = [
  'LEGAL', 'BUILDING_RULES', 'ASSEMBLY_MINUTES', 'CONTRACT',
  'MAINTENANCE', 'FINANCIAL_AUDIT', 'INSURANCE', 'GENERAL',
] as const;
export const BUILDING_DOCUMENT_ACCESS_LEVELS = ['ALL_RESIDENTS', 'OWNERS_ONLY', 'BOARD_ONLY'] as const;

export class UploadBuildingDocumentDto {
  @ApiProperty({ example: 'Building Regulations' })
  @IsString() @IsNotEmpty() @MaxLength(160)
  name!: string;

  @ApiProperty({ enum: BUILDING_DOCUMENT_CATEGORIES })
  @IsString() @IsIn(BUILDING_DOCUMENT_CATEGORIES)
  category!: typeof BUILDING_DOCUMENT_CATEGORIES[number];

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({ example: '2026-12-03' })
  @IsOptional() @IsDateString()
  documentDate?: string;

  @ApiProperty({ enum: BUILDING_DOCUMENT_ACCESS_LEVELS })
  @IsIn(BUILDING_DOCUMENT_ACCESS_LEVELS)
  accessLevel!: typeof BUILDING_DOCUMENT_ACCESS_LEVELS[number];
}

export class UpdateBuildingDocumentDto extends PartialType(UploadBuildingDocumentDto) {}
