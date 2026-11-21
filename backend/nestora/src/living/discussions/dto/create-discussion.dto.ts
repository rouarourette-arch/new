import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDiscussionDto {
  @ApiProperty({ description: 'Title of the discussion topic', example: 'Quiet hours policy proposal' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ description: 'Detailed discussion content or proposition', example: 'Let us agree on quiet hours starting at 10 PM on weekdays.' })
  @IsString()
  @IsNotEmpty()
  content: string;

  @ApiPropertyOptional({ description: 'Discussion category', example: 'RULES' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ description: 'Whether discussion is pinned to top' })
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;
}

export class UpdateDiscussionDto {
  @ApiPropertyOptional({ description: 'Title of the discussion topic' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  title?: string;

  @ApiPropertyOptional({ description: 'Detailed discussion content' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  content?: string;

  @ApiPropertyOptional({ description: 'Discussion category' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ description: 'Whether discussion is pinned to top' })
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;
}

export class CreateCommentDto {
  @ApiProperty({ description: 'Comment body', example: 'I agree with this proposal!' })
  @IsString()
  @IsNotEmpty()
  content: string;

  @ApiPropertyOptional({ description: 'Optional parent comment ID for replies' })
  @IsOptional()
  @IsString()
  parentId?: string;
}
