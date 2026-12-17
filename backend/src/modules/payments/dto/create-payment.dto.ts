import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString } from "class-validator";

export class CreatePaymentIntentDto {
  @ApiProperty({ example: "ord_123" })
  @IsString()
  @IsNotEmpty()
  orderId!: string;
}
