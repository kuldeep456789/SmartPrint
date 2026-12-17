import { Body, Controller, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { CreateSessionDto } from "./dto/create-session.dto";
import { SessionsService } from "./sessions.service";

@ApiTags("customer-sessions")
@Controller("customer-sessions")
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Post()
  @ApiOperation({
    summary: "Create short-lived anonymous customer session scoped to a shop",
  })
  async create(@Body() dto: CreateSessionDto) {
    return this.sessionsService.createSession(dto.shopSlug);
  }
}
