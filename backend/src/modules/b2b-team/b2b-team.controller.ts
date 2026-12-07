import { Request, Response } from 'express';
import { B2BTeamService } from './b2b-team.service';
import { InviteTeamMemberDto, UpdateTeamMemberDto, TeamMemberParamsDto, PartnerRoleDto, RoleParamsDto } from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { partnerScope } from '../../common/guards/b2b.guard';

export class B2BTeamController {
  constructor(private service: B2BTeamService) {}

  list = async (req: Request, res: Response) => {
    const { partnerId } = partnerScope(req.user);
    const data = await this.service.list(partnerId);
    SuccessResponseDto.send(res, { message: 'Team retrieved successfully', data, req });
  };

  invite = async (req: Request, res: Response) => {
    const { partnerId, userId } = partnerScope(req.user);
    const dto = InviteTeamMemberDto.parse(req.body);
    const data = await this.service.invite(partnerId, userId, dto);
    SuccessResponseDto.created(res, { message: 'Team member invited', data, req });
  };

  roles = async (req: Request, res: Response) => {
    const { partnerId } = partnerScope(req.user);
    SuccessResponseDto.send(res, { message: 'Roles retrieved successfully', data: await this.service.roles(partnerId), req });
  };

  createRole = async (req: Request, res: Response) => {
    const { partnerId, userId } = partnerScope(req.user);
    const data = await this.service.createRole(partnerId, userId, PartnerRoleDto.parse(req.body));
    SuccessResponseDto.created(res, { message: 'Role created', data, req });
  };

  updateRole = async (req: Request, res: Response) => {
    const { partnerId, userId } = partnerScope(req.user);
    const data = await this.service.updateRole(partnerId, userId, RoleParamsDto.parse(req.params).roleId, PartnerRoleDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'Role updated', data, req });
  };

  deleteRole = async (req: Request, res: Response) => {
    const { partnerId } = partnerScope(req.user);
    await this.service.deleteRole(partnerId, RoleParamsDto.parse(req.params).roleId);
    SuccessResponseDto.send(res, { message: 'Role deleted', data: null, req });
  };

  update = async (req: Request, res: Response) => {
    const { partnerId, userId } = partnerScope(req.user);
    const params = TeamMemberParamsDto.parse(req.params);
    const dto = UpdateTeamMemberDto.parse(req.body);
    const data = await this.service.update(partnerId, userId, params.userId, dto);
    SuccessResponseDto.send(res, { message: 'Team member updated', data, req });
  };
}
