import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from "class-validator";

export class RegisterShopkeeperDto {
  @ApiProperty({ example: "rahul@smartprint.example" })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: "StrongPass#2026", minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ example: "Rahul Kumar" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName!: string;
}

export class LoginShopkeeperDto {
  @ApiProperty({ example: "rahul@smartprint.example" })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: "StrongPass#2026" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}
