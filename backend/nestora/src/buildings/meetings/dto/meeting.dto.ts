import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateMeetingDto {
  @ApiProperty({ description: 'Meeting title', example: 'Annual General Assembly 2026' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional({ description: 'Meeting agenda / description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ description: 'Scheduled meeting date and time', example: '2026-04-15T18:00:00Z' })
  @IsDateString()
  meetingDate: string;
}

export class UpdateMeetingDto {
  @ApiPropertyOptional({ description: 'Meeting title' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  title?: string;

  @ApiPropertyOptional({ description: 'Meeting agenda / description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Scheduled meeting date and time' })
  @IsOptional()
  @IsDateString()
  meetingDate?: string;

  @ApiPropertyOptional({
    description: 'Meeting status',
    enum: ['PLANNED', 'COMPLETED', 'CANCELLED'],
  })
  @IsOptional()
  @IsIn(['PLANNED', 'COMPLETED', 'CANCELLED'])
  status?: string;
}

export class CreateVoteDto {
  @ApiProperty({ description: 'Vote motion / question title', example: 'Approve elevator maintenance contract renewal' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional({ description: 'Motion description and context' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ description: 'Voting opening date', example: '2026-04-15T18:30:00Z' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ description: 'Voting closing date', example: '2026-04-20T23:59:59Z' })
  @IsDateString()
  endDate: string;
}

export class UpdateVoteDto {
  @ApiPropertyOptional({ description: 'Vote motion / question title' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  title?: string;

  @ApiPropertyOptional({ description: 'Motion description and context' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Voting opening date' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Voting closing date' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Vote lifecycle status', enum: ['SCHEDULED', 'OPEN', 'CLOSED'] })
  @IsOptional()
  @IsIn(['SCHEDULED', 'OPEN', 'CLOSED'])
  status?: string;
}

export class CastVoteDto {
  @ApiProperty({
    description: 'Vote ballot choice',
    enum: ['FOR', 'AGAINST', 'ABSTAIN'],
    example: 'FOR',
  })
  @IsIn(['FOR', 'AGAINST', 'ABSTAIN'])
  choice: 'FOR' | 'AGAINST' | 'ABSTAIN';
}

