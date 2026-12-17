import { ApiProperty } from "@nestjs/swagger";
import { PaymentMethod } from "@prisma/client";
import { IsEnum, IsNotEmpty, IsString } from "class-validator";

export class CreateOrderDto {
  @ApiProperty({ example: "upl_123" })
  @IsString()
  @IsNotEmpty()
  uploadId!: string;

  @ApiProperty({ example: "quo_123" })
  @IsString()
  @IsNotEmpty()
  quoteId!: string;

  @ApiProperty({ enum: PaymentMethod, example: PaymentMethod.ONLINE })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;
}
