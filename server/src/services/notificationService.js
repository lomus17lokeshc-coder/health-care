import { Notification } from '../models/Notification.js';
import { emitToUser } from './socketService.js';

export async function createNotification({ userId, title, message, type = 'queue', relatedTokenId = null }) {
  if (!userId) return null;
  const doc = await Notification.create({
    userId,
    title,
    message,
    type,
    relatedTokenId,
    read: false,
  });
  emitToUser(String(userId), 'notification:new', doc.toJSON());
  return doc;
}
