import { catalog } from '../../../shared/features/ranking/checkpoints'
import { checkpointRpc } from '../../features/ranking/checkpoints'

export default defineEventHandler(event => checkpointRpc(event, 'rankup_checkpoint_admin', { p_action: 'list', p_data: {} }, catalog))
