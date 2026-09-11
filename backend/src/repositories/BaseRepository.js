/**
 * BaseRepository — generic Mongoose CRUD operations.
 * All model-specific repositories extend this class.
 */
export class BaseRepository {
  constructor(model) {
    this.model = model;
  }

  async findById(id, options = {}) {
    const query = this.model.findById(id);
    if (options.select) query.select(options.select);
    if (options.populate) query.populate(options.populate);
    if (options.lean) query.lean();
    if (options.includeDeleted) query.setOptions({ includeDeleted: true });
    return query.exec();
  }

  async findOne(filter = {}, options = {}) {
    const query = this.model.findOne(filter);
    if (options.select) query.select(options.select);
    if (options.populate) query.populate(options.populate);
    if (options.lean) query.lean();
    if (options.includeDeleted) query.setOptions({ includeDeleted: true });
    return query.exec();
  }

  async find(filter = {}, options = {}) {
    const query = this.model.find(filter);
    if (options.select) query.select(options.select);
    if (options.populate) query.populate(options.populate);
    if (options.sort) query.sort(options.sort);
    if (options.skip) query.skip(options.skip);
    if (options.limit) query.limit(options.limit);
    if (options.lean) query.lean();
    if (options.includeDeleted) query.setOptions({ includeDeleted: true });
    return query.exec();
  }

  async count(filter = {}, options = {}) {
    const query = this.model.countDocuments(filter);
    if (options.includeDeleted) query.setOptions({ includeDeleted: true });
    return query.exec();
  }

  async create(data) {
    const doc = new this.model(data);
    return doc.save();
  }

  async insertMany(dataArray) {
    return this.model.insertMany(dataArray);
  }

  async updateById(id, update, options = {}) {
    return this.model.findByIdAndUpdate(
      id,
      update,
      { new: true, runValidators: true, ...options }
    );
  }

  async updateOne(filter, update, options = {}) {
    return this.model.findOneAndUpdate(
      filter,
      update,
      { new: true, runValidators: true, ...options }
    );
  }

  async updateMany(filter, update) {
    return this.model.updateMany(filter, update, { runValidators: true });
  }

  async deleteById(id) {
    return this.model.findByIdAndDelete(id);
  }

  async deleteOne(filter) {
    return this.model.findOneAndDelete(filter);
  }

  async softDeleteById(id) {
    return this.model.findByIdAndUpdate(
      id,
      { deletedAt: new Date() },
      { new: true }
    );
  }

  async exists(filter) {
    return this.model.exists(filter);
  }

  async aggregate(pipeline) {
    return this.model.aggregate(pipeline);
  }

  /**
   * Paginated find with total count.
   * Returns { docs, total }
   */
  async paginate(filter = {}, { page = 1, limit = 20, sort = { createdAt: -1 }, select, populate, lean = true } = {}) {
    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      this.find(filter, { skip, limit, sort, select, populate, lean }),
      this.count(filter),
    ]);
    return { docs, total };
  }
}
