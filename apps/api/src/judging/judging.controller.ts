import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { UserRole } from '@gdg/types';
import { JudgingService } from './judging.service';
import {
  CreateJudgingCriteriaDto,
  UpdateJudgingCriteriaDto,
  AssignJudgeDto,
  SubmitJudgingScoreDto,
  FinalizeResultsDto
} from './dto/judging.dto';

@Controller('events/:eventId/judging')
@UseGuards(AuthGuard, RolesGuard)
export class JudgingController {
  constructor(private readonly judgingService: JudgingService) {}

  // ===========================================================================
  // CRITERIA ENDPOINTS
  // ===========================================================================

  @Post('criteria')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async createCriteria(
    @Param('eventId') eventId: string,
    @Body() dto: CreateJudgingCriteriaDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.createCriteria(eventId, dto, userId, userRole);
  }

  @Get('criteria')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.PARTICIPANT)
  async getCriteria(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.getCriteria(eventId, userId, userRole);
  }

  @Patch('criteria/:criteriaId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async updateCriteria(
    @Param('eventId') eventId: string,
    @Param('criteriaId') criteriaId: string,
    @Body() dto: UpdateJudgingCriteriaDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.updateCriteria(eventId, criteriaId, dto, userId, userRole);
  }

  @Delete('criteria/:criteriaId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async deleteCriteria(
    @Param('eventId') eventId: string,
    @Param('criteriaId') criteriaId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.deleteCriteria(eventId, criteriaId, userId, userRole);
  }

  // ===========================================================================
  // JUDGES ENDPOINTS
  // ===========================================================================

  @Post('judges')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async assignJudge(
    @Param('eventId') eventId: string,
    @Body() dto: AssignJudgeDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.assignJudge(eventId, dto, userId, userRole);
  }

  @Get('judges')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.PARTICIPANT)
  async getJudges(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.getJudges(eventId, userId, userRole);
  }

  @Delete('judges/:judgeId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async removeJudge(
    @Param('eventId') eventId: string,
    @Param('judgeId') judgeId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.removeJudge(eventId, judgeId, userId, userRole);
  }

  // ===========================================================================
  // SCORES ENDPOINTS
  // ===========================================================================

  @Post('scores')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.PARTICIPANT)
  async submitScore(
    @Param('eventId') eventId: string,
    @Body() dto: SubmitJudgingScoreDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.submitScore(eventId, dto, userId, userRole);
  }

  @Get('scores')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.PARTICIPANT)
  async getScores(
    @Param('eventId') eventId: string,
    @Query('teamId') teamId: string | undefined,
    @Query('judgeId') judgeId: string | undefined,
    @Query('criteriaId') criteriaId: string | undefined,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.getScores(
      eventId,
      { teamId, judgeId, criteriaId },
      userId,
      userRole
    );
  }

  // ===========================================================================
  // LEADERBOARD & RESULTS ENDPOINTS
  // ===========================================================================

  @Get('leaderboard')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.PARTICIPANT)
  async getLeaderboard(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.getLeaderboard(eventId, userId, userRole);
  }

  @Post('results/finalize')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async finalizeResults(
    @Param('eventId') eventId: string,
    @Body() dto: FinalizeResultsDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.judgingService.finalizeResults(eventId, dto, userId, userRole);
  }
}
