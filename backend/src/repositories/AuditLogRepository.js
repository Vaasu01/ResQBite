import { AuditLog } from "../models/AuditLog.js";
import { BaseRepository } from "./BaseRepository.js";

class AuditLogRepository extends BaseRepository {
  constructor() {
    super(AuditLog);
  }

  async log({
    action,
    actorId = null,
    actorRole = "system",
    targetModel = null,
    targetId = null,
    before = null,
    after = null,
    ipAddress = null,
    userAgent = null,
    note = null,
    success = true,
    errorMessage = null,
  }) {
    return this.create({
      action,
      actorId,
      actorRole,
      targetModel,
      targetId,
      before,
      after,
      ipAddress,
      userAgent,
      note,
      success,
      errorMessage,
    });
  }

  async findByActor(actorId, { page, limit, sort } = {}) {
    return this.paginate({ actorId }, { page, limit, sort });
  }

  async findByAction(action, { page, limit, sort } = {}) {
    return this.paginate({ action }, { page, limit, sort });
  }

  async findByTarget(targetModel, targetId, { page, limit, sort } = {}) {
    return this.paginate({ targetModel, targetId }, { page, limit, sort });
  }

  async findAllPaginated({ page, limit, sort, filter = {}, populate = [{ path: "actorId", select: "name email role organizationName" }] } = {}) {
    return this.paginate(filter, { page, limit, sort, populate });
  }
}

export const auditLogRepository = new AuditLogRepository();
