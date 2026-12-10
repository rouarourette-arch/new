import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class RejectSettlementDto {
  @ApiPropertyOptional({ example: 'The amount received was different.' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}
