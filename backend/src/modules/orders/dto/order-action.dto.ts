import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";

export class CancelShopOrderDto {
  @ApiPropertyOptional({ example: "Customer requested cancellation at counter" })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  reason?: string;
}
