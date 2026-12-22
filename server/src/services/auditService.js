import { AuditLog } from '../models/AuditLog.js';
import { logger } from '../config/logger.js';

export async function recordAudit({ actor, action, targetType = '', targetId = '', details = {}, req = null }) {
  try {
    await AuditLog.create({
      actorId: actor?._id || actor?.id || null,
      actorRole: actor?.role || 'system',
      actorName: actor?.name || 'System',
      action,
      targetType,
      targetId: targetId ? String(targetId) : '',
      details,
      ipAddress: req?.ip || '',
    });
  } catch (err) {
    logger.warn('Failed to write audit log', { action, message: err.message });
  }
}
