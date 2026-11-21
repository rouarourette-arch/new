import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateMaintenanceRequestDto {
  @ApiProperty({ description: 'Title of maintenance issue', example: 'Water leak in basement parking' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ description: 'Detailed issue description', example: 'Continuous water leakage near parking space 14' })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiProperty({ description: 'Issue category', example: 'PLUMBING' })
  @IsString()
  @IsNotEmpty()
  category: string;

  @ApiProperty({ description: 'Priority level', example: 'HIGH', enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] })
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
  priority: string;

  @ApiPropertyOptional({ description: 'Optional apartment ID if inside unit', example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  @IsOptional()
  @IsUUID()
  apartmentId?: string;
}

export class ReviewMaintenanceRequestDto {
  @ApiProperty({
    description: 'New maintenance request status',
    enum: ['PENDING', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'IN_PROGRESS', 'COMPLETED', 'CLOSED'],
    example: 'ACCEPTED',
  })
  @IsIn(['PENDING', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'IN_PROGRESS', 'COMPLETED', 'CLOSED'])
  status: 'PENDING' | 'UNDER_REVIEW' | 'ACCEPTED' | 'REJECTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CLOSED';

  @ApiPropertyOptional({ description: 'Review decision notes or reason' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Rejection reason alias' })
  @IsOptional()
  @IsString()
  rejectionReason?: string;
}

export class CreateServiceProviderDto {
  @ApiProperty({ description: 'Company name', example: 'Tunisie Ascenseurs SARL' })
  @IsString()
  @IsNotEmpty()
  companyName: string;

  @ApiProperty({ description: 'Contact person full name', example: 'Mohamed Ben Ali' })
  @IsString()
  @IsNotEmpty()
  contactName: string;

  @ApiProperty({ description: 'Phone number', example: '+216 71 000 111' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ description: 'Email address', example: 'contact@tunisieascenseurs.com' })
  @IsString()
  @IsNotEmpty()
  email: string;

  @ApiPropertyOptional({ description: 'Service category', example: 'PLUMBING' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ description: 'User ID of linked provider account' })
  @IsOptional()
  @IsUUID()
  userId?: string;
}

export class CreateInterventionDto {
  @ApiProperty({ description: 'Maintenance Request ID' })
  @IsUUID()
  maintenanceRequestId: string;

  @ApiProperty({ description: 'Service Provider ID' })
  @IsUUID()
  serviceProviderId: string;

  @ApiProperty({ description: 'Work instructions and requirements', example: 'Inspect hydraulic pump and replace damaged seals' })
  @IsString()
  @IsNotEmpty()
  instructions: string;

  @ApiPropertyOptional({ description: 'Planned intervention date', example: '2026-03-15' })
  @IsOptional()
  @IsDateString()
  plannedDate?: string;
}

export class UpdateInterventionDto {
  @ApiPropertyOptional({
    description: 'Status of intervention',
    enum: ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
    example: 'IN_PROGRESS',
  })
  @IsOptional()
  @IsIn(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])
  status?: string;

  @ApiPropertyOptional({ description: 'Progress percentage (0 to 100)', example: 50 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  progress?: number;

  @ApiPropertyOptional({ description: 'Updated instructions or work report' })
  @IsOptional()
  @IsString()
  instructions?: string;
}

