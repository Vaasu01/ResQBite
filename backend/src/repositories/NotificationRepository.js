import { Notification } from "../models/Notification.js";
import { BaseRepository } from "./BaseRepository.js";

class NotificationRepository extends BaseRepository {
  constructor() {
    super(Notification);
  }

  async findByRecipient(recipientId, { page, limit, sort, unreadOnly = false } = {}) {
    const filter = { recipientId };
    if (unreadOnly) filter.isRead = false;
    return this.paginate(filter, { page, limit, sort });
  }

  async countUnread(recipientId) {
    return this.count({ recipientId, isRead: false });
  }

  async markAsRead(id, recipientId) {
    return this.updateOne(
      { _id: id, recipientId },
      { isRead: true, readAt: new Date() }
    );
  }

  async markAllAsRead(recipientId) {
    return this.model.updateMany(
      { recipientId, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
  }

  async deleteForRecipient(recipientId) {
    return this.model.deleteMany({ recipientId });
  }

  async deleteOneForRecipient(id, recipientId) {
    return this.model.findOneAndDelete({ _id: id, recipientId });
  }
}

export const notificationRepository = new NotificationRepository();
