import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  LoginShopkeeperDto,
  RefreshTokenDto,
  RegisterShopkeeperDto,
} from "./dto/auth.dto";
import { ShopkeeperAuthService } from "./shopkeeper-auth.service";

@ApiTags("shopkeeper-auth")
@Controller("shopkeeper/auth")
export class ShopkeeperAuthController {
  constructor(private readonly authService: ShopkeeperAuthService) {}

  @Post("register")
  @ApiOperation({ summary: "Register a new shopkeeper account" })
  async register(@Body() dto: RegisterShopkeeperDto) {
    return this.authService.register(dto);
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Authenticate shopkeeper and issue access/refresh tokens" })
  async login(@Body() dto: LoginShopkeeperDto) {
    return this.authService.login(dto);
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Rotate refresh token and issue a fresh access token" })
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto);
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Revoke shopkeeper refresh session" })
  async logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto);
  }
}
