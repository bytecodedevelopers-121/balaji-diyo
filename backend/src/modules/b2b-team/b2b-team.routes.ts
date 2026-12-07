import { Router } from 'express';
import { b2bTeamController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { requirePartnerUser, requireActivePartner, requirePartnerPermission } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';

const router = Router();

// Every team route: partner user + ACTIVE agency + team permission. The tenant
// is taken from the session (req.user.b2bPartnerId), never from the request.
router.use(authenticate, requirePartnerUser, requireActivePartner, requirePartnerPermission('read:portal_team'));

router.get('/', asyncHandler(b2bTeamController.list));
router.get('/roles', asyncHandler(b2bTeamController.roles));
router.post('/roles', requirePartnerPermission('create:portal_team'), asyncHandler(b2bTeamController.createRole));
router.patch('/roles/:roleId', requirePartnerPermission('update:portal_team'), asyncHandler(b2bTeamController.updateRole));
router.delete('/roles/:roleId', requirePartnerPermission('update:portal_team'), asyncHandler(b2bTeamController.deleteRole));
router.post('/invite', requirePartnerPermission('create:portal_team'), asyncHandler(b2bTeamController.invite));
router.patch('/:userId', requirePartnerPermission('update:portal_team'), asyncHandler(b2bTeamController.update));

export default router;
