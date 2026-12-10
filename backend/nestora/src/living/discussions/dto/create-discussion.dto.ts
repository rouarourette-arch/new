import { IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDiscussionDto {
  @ApiProperty({ description: 'Title of the discussion topic', example: 'Quiet hours policy proposal' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiProperty({ description: 'Detailed discussion content or proposition', example: 'Let us agree on quiet hours starting at 10 PM on weekdays.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  content: string;

  @ApiPropertyOptional({ description: 'Stable request UUID for safe retries' })
  @IsOptional()
  @IsUUID()
  clientRequestId?: string;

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
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ description: 'Detailed discussion content' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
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
  @MaxLength(3000)
  content: string;

  @ApiPropertyOptional({ description: 'Optional parent comment ID for replies' })
  @IsOptional()
  @IsString()
  @IsUUID()
  parentId?: string;

  @ApiPropertyOptional({ description: 'Stable request UUID for safe retries' })
  @IsOptional()
  @IsUUID()
  clientRequestId?: string;
}
