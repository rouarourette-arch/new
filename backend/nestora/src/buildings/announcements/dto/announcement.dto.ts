import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateAnnouncementDto {
  @ApiProperty({ description: 'Announcement title', example: 'Annual General Assembly Meeting scheduled' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ description: 'Announcement detailed content or body', example: 'Please be informed that the general assembly will take place on Saturday...' })
  @IsString()
  @IsNotEmpty()
  content: string;

  @ApiPropertyOptional({ description: 'Optional publication date (defaults to now)', example: '2026-03-20T10:00:00Z' })
  @IsOptional()
  @IsDateString()
  publishedAt?: string;

  @ApiPropertyOptional({ enum: ['General Notice', 'Maintenance Window', 'Community Event', 'Urgent Alert', 'Policy Update'] })
  @IsOptional()
  @IsIn(['General Notice', 'Maintenance Window', 'Community Event', 'Urgent Alert', 'Policy Update'])
  category?: string;

  @ApiPropertyOptional({ description: 'Target audience for the announcement', example: 'ALL_RESIDENTS' })
  @IsOptional()
  @IsIn(['ALL_RESIDENTS', 'OWNERS_ONLY', 'BOARD_ONLY'])
  targetAudience?: string;

  @ApiPropertyOptional({ description: 'Whether to pin this announcement at the top', example: true })
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @ApiPropertyOptional({ description: 'Alias for isPinned', example: true })
  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class UpdateAnnouncementDto {
  @ApiPropertyOptional({ description: 'Announcement title' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  title?: string;

  @ApiPropertyOptional({ description: 'Announcement content' })
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional({ enum: ['General Notice', 'Maintenance Window', 'Community Event', 'Urgent Alert', 'Policy Update'] })
  @IsOptional()
  @IsIn(['General Notice', 'Maintenance Window', 'Community Event', 'Urgent Alert', 'Policy Update'])
  category?: string;

  @ApiPropertyOptional({ description: 'Target audience for the announcement' })
  @IsOptional()
  @IsIn(['ALL_RESIDENTS', 'OWNERS_ONLY', 'BOARD_ONLY'])
  targetAudience?: string;

  @ApiPropertyOptional({ description: 'Whether to pin this announcement' })
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @ApiPropertyOptional({ description: 'Alias for isPinned' })
  @IsOptional()
  @IsBoolean()
  pinned?: boolean;

  @ApiPropertyOptional({ description: 'Announcement ID' })
  @IsOptional()
  @IsString()
  id?: string;

  @ApiPropertyOptional({ description: 'Creation or published date' })
  @IsOptional()
  @IsString()
  date?: string;

  @ApiPropertyOptional({ description: 'Author name' })
  @IsOptional()
  @IsString()
  author?: string;
}

