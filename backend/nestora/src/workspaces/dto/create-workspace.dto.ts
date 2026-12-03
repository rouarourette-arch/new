
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
  IsInt,
  Min,
} from 'class-validator';

export enum WorkspaceType {
  BUILDING = 'BUILDING',
  LIVING = 'LIVING',
  /** @deprecated Retained as an input alias for existing clients. */
  HOUSEHOLD = 'HOUSEHOLD',
}

export class CreateWorkspaceDto {
  @ApiProperty({ example: 'Résidence Les Palmiers' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'Residential co-ownership in downtown' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    enum: [WorkspaceType.LIVING, WorkspaceType.BUILDING, WorkspaceType.HOUSEHOLD],
    example: WorkspaceType.BUILDING,
    description: 'Use LIVING or BUILDING. HOUSEHOLD remains accepted for compatibility.',
  })
  @IsEnum(WorkspaceType)
  type!: WorkspaceType;

  @ApiPropertyOptional({ example: '15 Avenue Habib Bourguiba' })
  @ValidateIf((o: CreateWorkspaceDto) =>
    o.type === WorkspaceType.BUILDING || o.address !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  address?: string;

  @ApiPropertyOptional({ example: 'Tunis' })
  @ValidateIf((o: CreateWorkspaceDto) =>
    o.type === WorkspaceType.BUILDING || o.city !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ example: 6 })
  @ValidateIf((o: CreateWorkspaceDto) =>
    o.type === WorkspaceType.BUILDING ||
    o.numberOfFloors !== undefined,
  )
  @IsInt()
  @Min(1)
  numberOfFloors?: number;
}
