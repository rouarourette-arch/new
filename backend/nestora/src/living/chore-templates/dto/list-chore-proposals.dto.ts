import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ChoreProposalStatus } from '../../../../../generated/prisma/client.js';

export class ListChoreProposalsDto {
  @ApiPropertyOptional({ enum: ChoreProposalStatus })
  @IsOptional()
  @IsEnum(ChoreProposalStatus)
  status?: ChoreProposalStatus;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}
