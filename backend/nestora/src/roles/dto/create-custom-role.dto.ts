import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateCustomRoleDto {
  @ApiProperty({
    example: 'MAINTENANCE_SUPERVISOR',
    description: 'Unique name of the custom role within the workspace',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(50)
  name!: string;

  @ApiPropertyOptional({
    example: 'Coordinates building maintenance and intervention tracking',
    description: 'Description of the role duties and purpose',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @ApiProperty({
    example: ['maintenance:view', 'maintenance:process', 'interventions:assign'],
    description: 'List of permission codes to grant to this role',
    type: [String],
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  permissionCodes!: string[];
}

