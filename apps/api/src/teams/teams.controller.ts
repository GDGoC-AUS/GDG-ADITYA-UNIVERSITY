import { Controller, Get, Post, Body, Param, Patch, Delete, UseGuards } from '@nestjs/common';
import { TeamsService } from './teams.service';
import { CreateTeamDto, InviteTeamMemberDto, RespondToInvitationDto } from './dto/team.dto';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { UserRole } from '@gdg/types';
import { AuthUser } from '../auth/auth.service';

@Controller('teams')
@UseGuards(AuthGuard)
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  /**
   * Create a new team
   */
  @Post()
  create(@Body() createTeamDto: CreateTeamDto, @CurrentUser() user: AuthUser) {
    return this.teamsService.create(createTeamDto, user.id);
  }

  /**
   * Get user's teams
   */
  @Get('my-teams')
  findMyTeams(@CurrentUser() user: AuthUser) {
    return this.teamsService.findByUser(user.id);
  }

  /**
   * Get user's pending invitations
   */
  @Get('invitations')
  findInvitations(@CurrentUser() user: AuthUser) {
    return this.teamsService.findInvitationsByUser(user.id);
  }

  /**
   * Get teams for an event
   */
  @Get('event/:eventId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  findByEvent(@Param('eventId') eventId: string, @CurrentUser() user: AuthUser) {
    return this.teamsService.findByEvent(eventId, user.id, user.role);
  }

  /**
   * Get team by ID
   */
  @Get(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.teamsService.findOne(id, user.id, user.role);
  }

  /**
   * Invite member to team
   */
  @Post('invite')
  inviteMember(@Body() inviteDto: InviteTeamMemberDto, @CurrentUser() user: AuthUser) {
    return this.teamsService.inviteMember(inviteDto, user.id);
  }

  /**
   * Respond to invitation
   */
  @Patch('invitations/:id/respond')
  respondToInvitation(
    @Param('id') id: string,
    @Body() respondDto: RespondToInvitationDto,
    @CurrentUser() user: AuthUser
  ) {
    const accept = respondDto.accept === 'true';
    return this.teamsService.respondToInvitation(id, user.id, accept);
  }

  /**
   * Leave team
   */
  @Delete(':id/leave')
  leaveTeam(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.teamsService.leaveTeam(id, user.id);
  }

  /**
   * Remove team member (leader only)
   */
  @Delete(':teamId/members/:memberId')
  removeMember(
    @Param('teamId') teamId: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: AuthUser
  ) {
    return this.teamsService.removeMember(teamId, memberId, user.id);
  }
}
