import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CurrentShopkeeper,
  type AuthenticatedShopkeeper,
} from "@/modules/auth/current-shopkeeper.decorator";
import { ShopkeeperAuthGuard } from "@/modules/auth/shopkeeper-auth.guard";
import { PrintAgentsService } from "./print-agents.service";

@ApiTags("shopkeeper-print-agents")
@ApiBearerAuth()
@UseGuards(ShopkeeperAuthGuard)
@Controller("shopkeeper/print-agents")
export class ShopkeeperAgentsController {
  constructor(private readonly agentsService: PrintAgentsService) {}

  @Post("pairing-code")
  @ApiOperation({
    summary: "Issue a one-time short-lived pairing code for the shop's Windows Print Agent",
  })
  async createPairingCode(@CurrentShopkeeper() user: AuthenticatedShopkeeper) {
    return this.agentsService.createPairingCode(user.userId);
  }

  @Get()
  @ApiOperation({ summary: "List enrolled print agents for the authenticated shop" })
  async listAgents(@CurrentShopkeeper() user: AuthenticatedShopkeeper) {
    return this.agentsService.listAgentsForShop(user.userId);
  }

  @Post(":agentId/revoke")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Immediately revoke a print agent credential" })
  async revokeAgent(
    @CurrentShopkeeper() user: AuthenticatedShopkeeper,
    @Param("agentId") agentId: string
  ) {
    return this.agentsService.revokeAgent(user.userId, agentId);
  }
}
