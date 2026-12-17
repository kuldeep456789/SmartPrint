import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import {
  CurrentPrintAgent,
  type AuthenticatedPrintAgent,
} from "./current-agent.decorator";
import {
  AgentHeartbeatDto,
  AgentJobAttemptDto,
  AgentJobFailedDto,
  AgentJobProgressDto,
  AgentJobSucceededDto,
  EnrollPrintAgentDto,
} from "./dto/agent.dto";
import { PrintAgentAuthGuard } from "./print-agent-auth.guard";
import { PrintAgentsService } from "./print-agents.service";
import { PrintJobsService } from "@/modules/print-jobs/print-jobs.service";

@ApiTags("print-agents")
@Controller("print-agents")
export class PrintAgentsController {
  constructor(
    private readonly agentsService: PrintAgentsService,
    private readonly jobsService: PrintJobsService
  ) {}

  @Post("enroll")
  @ApiOperation({
    summary: "Redeem one-time pairing code and receive a device-specific credential",
  })
  async enroll(@Body() dto: EnrollPrintAgentDto) {
    return this.agentsService.enrollAgent(dto);
  }

  @Post("heartbeat")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PrintAgentAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Report agent connectivity and printer queue health" })
  async heartbeat(
    @CurrentPrintAgent() agent: AuthenticatedPrintAgent,
    @Body() dto: AgentHeartbeatDto
  ) {
    return this.agentsService.heartbeat(agent, dto);
  }

  @Post("jobs/claim")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PrintAgentAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Claim the next eligible queued print job for this agent's shop/printer",
  })
  async claim(@CurrentPrintAgent() agent: AuthenticatedPrintAgent) {
    return this.jobsService.claimNextJob(agent);
  }

  @Get("jobs/:jobId/download")
  @UseGuards(PrintAgentAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Stream private PDF bytes using a short-lived job/agent-scoped token",
  })
  async download(
    @CurrentPrintAgent() agent: AuthenticatedPrintAgent,
    @Param("jobId") jobId: string,
    @Query("token") token: string,
    @Res() res: Response
  ) {
    const bytes = await this.jobsService.getJobPdfBytes(agent, jobId, token);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", String(bytes.length));
    res.setHeader("Cache-Control", "no-store");
    res.send(bytes);
  }

  @Post("jobs/:jobId/started")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PrintAgentAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Mark leased job as DOWNLOADING" })
  async started(
    @CurrentPrintAgent() agent: AuthenticatedPrintAgent,
    @Param("jobId") jobId: string,
    @Body() dto: AgentJobAttemptDto
  ) {
    return this.jobsService.markStarted(agent, jobId, dto.attemptId);
  }

  @Post("jobs/:jobId/progress")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PrintAgentAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Report job progress stage (DOWNLOADING / SENT_TO_PRINTER)" })
  async progress(
    @CurrentPrintAgent() agent: AuthenticatedPrintAgent,
    @Param("jobId") jobId: string,
    @Body() dto: AgentJobProgressDto
  ) {
    return this.jobsService.reportProgress(agent, jobId, dto);
  }

  @Post("jobs/:jobId/succeeded")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PrintAgentAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Report successful submission to Windows print spooler",
  })
  async succeeded(
    @CurrentPrintAgent() agent: AuthenticatedPrintAgent,
    @Param("jobId") jobId: string,
    @Body() dto: AgentJobSucceededDto
  ) {
    return this.jobsService.markSucceeded(agent, jobId, dto);
  }

  @Post("jobs/:jobId/failed")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PrintAgentAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Report classified error and trigger bounded retry or terminal failure",
  })
  async failed(
    @CurrentPrintAgent() agent: AuthenticatedPrintAgent,
    @Param("jobId") jobId: string,
    @Body() dto: AgentJobFailedDto
  ) {
    return this.jobsService.markFailed(agent, jobId, dto);
  }
}
