import {
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateBuildingDocumentDto {
  @ApiProperty({ description: 'Document name / title', example: 'Internal Building Regulations 2026' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: 'File URL / storage link', example: 'https://storage.nestora.app/docs/regulations.pdf' })
  @IsString()
  @IsNotEmpty()
  fileUrl: string;

  @ApiProperty({
    description: 'Document category (e.g., REGULATION, CONTRACT, ASSEMBLY_MINUTES, INSURANCE, INVOICE)',
    example: 'REGULATION',
  })
  @IsString()
  @IsNotEmpty()
  category: string;

  @ApiPropertyOptional({ description: 'Access level for document visibility', example: 'ALL_RESIDENTS' })
  @IsOptional()
  @IsString()
  accessLevel?: string;

  @ApiPropertyOptional({ description: 'Short description of the document content' })
  @IsOptional()
  @IsString()
  description?: string;
}

