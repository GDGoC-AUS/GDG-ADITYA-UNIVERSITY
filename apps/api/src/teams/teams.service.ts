import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTeamDto, InviteTeamMemberDto } from './dto/team.dto';
import { TeamMemberRole, InvitationStatus } from '@prisma/client';
import { EmailService } from '../auth/email.service';

@Injectable()
export class TeamsService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService
  ) {}

  /**
   * Create a new team
   */
  async create(dto: CreateTeamDto, userId: string): Promise<any> {
    // Check event exists and supports teams
    const event = await this.prisma.event.findUnique({
      where: { id: dto.eventId },
      select: {
        id: true,
        minTeamSize: true,
        maxTeamSize: true,
        capacity: true,
        capacityType: true,
        status: true
      }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (!event.minTeamSize && !event.maxTeamSize) {
      throw new BadRequestException('This event does not support team registration');
    }

    // Check if team name already exists for this event
    const existing = await this.prisma.team.findUnique({
      where: {
        eventId_name: {
          eventId: dto.eventId,
          name: dto.name
        }
      }
    });

    if (existing) {
      throw new ConflictException('A team with this name already exists for this event');
    }

    // Check if user already has a team for this event
    const userTeam = await this.prisma.teamMember.findFirst({
      where: {
        userId,
        team: {
          eventId: dto.eventId
        }
      }
    });

    if (userTeam) {
      throw new BadRequestException('You are already part of a team for this event');
    }

    // Check team capacity if applicable
    if (event.capacityType === 'TEAMS' && event.capacity) {
      const teamCount = await this.prisma.team.count({
        where: { eventId: dto.eventId }
      });

      if (teamCount >= event.capacity) {
        throw new BadRequestException('Maximum team capacity reached for this event');
      }
    }

    // Create team and add creator as leader
    return this.prisma.$transaction(async (tx) => {
      const team = await tx.team.create({
        data: {
          eventId: dto.eventId,
          name: dto.name,
          description: dto.description
        }
      });

      await tx.teamMember.create({
        data: {
          teamId: team.id,
          userId,
          role: TeamMemberRole.LEADER
        }
      });

      return tx.team.findUnique({
        where: { id: team.id },
        include: {
          members: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true
                }
              }
            }
          }
        }
      });
    });
  }

  /**
   * Get team by ID
   */
  async findOne(id: string): Promise<any> {
    const team = await this.prisma.team.findUnique({
      where: { id },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            minTeamSize: true,
            maxTeamSize: true
          }
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                profilePhoto: true,
                college: true
              }
            }
          }
        }
      }
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    return team;
  }

  /**
   * Get user's teams
   */
  async findByUser(userId: string): Promise<any[]> {
    return this.prisma.teamMember.findMany({
      where: { userId },
      include: {
        team: {
          include: {
            event: {
              select: {
                id: true,
                title: true,
                slug: true,
                eventType: true,
                coverImage: true
              }
            },
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true
                  }
                }
              }
            }
          }
        }
      }
    });
  }

  /**
   * Get teams for an event
   */
  async findByEvent(eventId: string): Promise<any[]> {
    return this.prisma.team.findMany({
      where: { eventId },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true
              }
            }
          }
        }
      },
      orderBy: { createdAt: 'asc' }
    });
  }

  /**
   * Invite member to team
   */
  async inviteMember(dto: InviteTeamMemberDto, senderId: string): Promise<any> {
    // Get team and check permissions
    const team = await this.prisma.team.findUnique({
      where: { id: dto.teamId },
      include: {
        event: {
          select: {
            id: true,
            maxTeamSize: true
          }
        },
        members: true
      }
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    // Check if sender is team leader
    const senderMembership = team.members.find((m) => m.userId === senderId);
    if (!senderMembership || senderMembership.role !== TeamMemberRole.LEADER) {
      throw new ForbiddenException('Only team leaders can invite members');
    }

    // Find recipient by email
    const recipient = await this.prisma.user.findUnique({
      where: { email: dto.recipientEmail }
    });

    if (!recipient) {
      throw new NotFoundException('User with this email not found');
    }

    // Check if recipient is already a member
    const existingMember = team.members.find((m) => m.userId === recipient.id);
    if (existingMember) {
      throw new BadRequestException('This user is already a team member');
    }

    // Check if recipient already has a team for this event
    const recipientTeam = await this.prisma.teamMember.findFirst({
      where: {
        userId: recipient.id,
        team: {
          eventId: team.event.id
        }
      }
    });

    if (recipientTeam) {
      throw new BadRequestException('This user is already part of another team for this event');
    }

    // Check team size limit
    if (team.event.maxTeamSize && team.members.length >= team.event.maxTeamSize) {
      throw new BadRequestException('Team has reached maximum size');
    }

    // Check if invitation already exists
    const existingInvitation = await this.prisma.teamInvitation.findUnique({
      where: {
        teamId_recipientId: {
          teamId: dto.teamId,
          recipientId: recipient.id
        }
      }
    });

    if (existingInvitation && existingInvitation.status === InvitationStatus.PENDING) {
      throw new ConflictException('An invitation to this user is already pending');
    }

    // Create invitation
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days expiry

    const invitation = await this.prisma.teamInvitation.create({
      data: {
        teamId: dto.teamId,
        senderId,
        recipientId: recipient.id,
        message: dto.message,
        expiresAt,
        status: InvitationStatus.PENDING
      },
      include: {
        team: {
          include: {
            event: {
              select: {
                id: true,
                title: true,
                slug: true
              }
            }
          }
        },
        sender: {
          select: {
            id: true,
            name: true,
            email: true
          }
        },
        recipient: {
          select: {
            id: true,
            name: true,
            email: true
          }
        }
      }
    });
    await this.emailService.sendTeamInvitation(
      invitation.recipient.email,
      invitation.recipient.name,
      invitation.sender.name,
      invitation.team.name,
      invitation.team.event.title,
      invitation.message || undefined
    );
    return invitation;
  }

  /**
   * Get user's pending invitations
   */
  async findInvitationsByUser(userId: string): Promise<any[]> {
    return this.prisma.teamInvitation.findMany({
      where: {
        recipientId: userId,
        status: InvitationStatus.PENDING,
        expiresAt: { gt: new Date() }
      },
      include: {
        team: {
          include: {
            event: {
              select: {
                id: true,
                title: true,
                slug: true,
                eventType: true,
                coverImage: true
              }
            },
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true
                  }
                }
              }
            }
          }
        },
        sender: {
          select: {
            id: true,
            name: true,
            email: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * Respond to team invitation
   */
  async respondToInvitation(invitationId: string, userId: string, accept: boolean): Promise<any> {
    const invitation = await this.prisma.teamInvitation.findUnique({
      where: { id: invitationId },
      include: {
        team: {
          include: {
            event: {
              select: {
                id: true,
                maxTeamSize: true
              }
            },
            members: true
          }
        }
      }
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    // Authorization
    if (invitation.recipientId !== userId) {
      throw new ForbiddenException('You can only respond to your own invitations');
    }

    // Check status
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException('This invitation has already been responded to');
    }

    // Check expiry
    if (invitation.expiresAt && invitation.expiresAt < new Date()) {
      await this.prisma.teamInvitation.update({
        where: { id: invitationId },
        data: { status: InvitationStatus.EXPIRED }
      });
      throw new BadRequestException('This invitation has expired');
    }

    if (accept) {
      // Check if user already has a team for this event
      const existingMembership = await this.prisma.teamMember.findFirst({
        where: {
          userId,
          team: {
            eventId: invitation.team.event.id
          }
        }
      });

      if (existingMembership) {
        throw new BadRequestException('You are already part of a team for this event');
      }

      // Check team size
      if (
        invitation.team.event.maxTeamSize &&
        invitation.team.members.length >= invitation.team.event.maxTeamSize
      ) {
        throw new BadRequestException('Team has reached maximum size');
      }

      // Accept invitation
      return this.prisma.$transaction(async (tx) => {
        await tx.teamInvitation.update({
          where: { id: invitationId },
          data: {
            status: InvitationStatus.ACCEPTED,
            respondedAt: new Date()
          }
        });

        await tx.teamMember.create({
          data: {
            teamId: invitation.teamId,
            userId,
            role: TeamMemberRole.MEMBER
          }
        });

        return tx.team.findUnique({
          where: { id: invitation.teamId },
          include: {
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true
                  }
                }
              }
            }
          }
        });
      });
    } else {
      // Decline invitation
      await this.prisma.teamInvitation.update({
        where: { id: invitationId },
        data: {
          status: InvitationStatus.DECLINED,
          respondedAt: new Date()
        }
      });

      return { message: 'Invitation declined' };
    }
  }

  /**
   * Leave team
   */
  async leaveTeam(teamId: string, userId: string): Promise<any> {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: {
        members: true
      }
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    const membership = team.members.find((m) => m.userId === userId);
    if (!membership) {
      throw new BadRequestException('You are not a member of this team');
    }

    // If leader is leaving and there are other members, promote someone
    if (membership.role === TeamMemberRole.LEADER && team.members.length > 1) {
      throw new BadRequestException(
        'Team leaders must transfer leadership before leaving. Remove all other members or promote a new leader first.'
      );
    }

    // If last member, delete team
    if (team.members.length === 1) {
      await this.prisma.team.delete({
        where: { id: teamId }
      });
      return { message: 'Team deleted as you were the last member' };
    }

    // Remove member
    await this.prisma.teamMember.delete({
      where: { id: membership.id }
    });

    return { message: 'Successfully left the team' };
  }

  /**
   * Remove team member (leader only)
   */
  async removeMember(teamId: string, memberId: string, leaderId: string): Promise<any> {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: {
        members: true
      }
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    const leaderMembership = team.members.find((m) => m.userId === leaderId);
    if (!leaderMembership || leaderMembership.role !== TeamMemberRole.LEADER) {
      throw new ForbiddenException('Only team leaders can remove members');
    }

    const memberToRemove = team.members.find((m) => m.userId === memberId);
    if (!memberToRemove) {
      throw new NotFoundException('Member not found in this team');
    }

    if (memberToRemove.role === TeamMemberRole.LEADER) {
      throw new BadRequestException('Cannot remove the team leader');
    }

    await this.prisma.teamMember.delete({
      where: { id: memberToRemove.id }
    });

    return { message: 'Member removed successfully' };
  }
}
