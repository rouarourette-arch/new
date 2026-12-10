import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsString, Max, MaxLength, Min, NotEquals } from 'class-validator';

export class AdjustMonthlyDuesDto {
  @ApiProperty({ description: 'Signed TND correction. Positive increases the obligation; negative reduces it.', example: -5.25 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @NotEquals(0)
  @Min(-9999999999.99)
  @Max(9999999999.99)
  amount!: number;

  @ApiProperty({ description: 'Reason for this auditable correction', example: 'Corrected shared expense allocation' })
  @IsString()
  @MaxLength(500)
  reason!: string;
}
