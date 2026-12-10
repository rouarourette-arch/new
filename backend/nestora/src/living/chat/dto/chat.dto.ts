import { IsArray, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateConversationDto {
  @ApiPropertyOptional({ description: 'Conversation title (optional for group conversations)', example: 'Household Main Chat' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ description: 'Conversation type: HOUSEHOLD or DIRECT', example: 'HOUSEHOLD' })
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional({ description: 'List of participant user UUIDs', type: [String] })
  @IsOptional()
  @IsArray()
  participantUserIds?: string[];
}

export class SendMessageDto {
  @ApiProperty({ description: 'Message text content', example: 'Hey everyone, groceries arrived!' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(3000)
  content: string;

  @ApiPropertyOptional({ description: 'Stable request UUID used to safely retry delivery' })
  @IsOptional()
  @IsUUID()
  clientMessageId?: string;
}
