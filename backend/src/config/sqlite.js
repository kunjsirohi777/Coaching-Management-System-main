const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'coaching.db');
const db = new DatabaseSync(DB_PATH);

const initSQLite = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS batches (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS enrollments (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL
    );
  `);
  console.log(`✅ SQLite database connected: ${DB_PATH}`);
};

const getByPath = (obj, fieldPath) =>
  fieldPath.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);

const setByPath = (obj, fieldPath, value) => {
  const parts = fieldPath.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') {
      cur[parts[i]] = {};
    }
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
};

const matchesQuery = (doc, query = {}) => {
  if (!query || Object.keys(query).length === 0) return true;
  for (const [key, condition] of Object.entries(query)) {
    if (key === '$or' && Array.isArray(condition)) {
      if (!condition.some((sub) => matchesQuery(doc, sub))) return false;
      continue;
    }
    if (key === '$and' && Array.isArray(condition)) {
      if (!condition.every((sub) => matchesQuery(doc, sub))) return false;
      continue;
    }
    const val = getByPath(doc, key);
    if (condition && typeof condition === 'object' && !(condition instanceof RegExp) && !(condition instanceof Date)) {
      if ('$regex' in condition) {
        const flags = condition.$options || '';
        const re = condition.$regex instanceof RegExp ? condition.$regex : new RegExp(condition.$regex, flags);
        if (typeof val !== 'string' || !re.test(val)) return false;
      }
      if ('$in' in condition && !condition.$in.includes(val)) return false;
      if ('$nin' in condition && condition.$nin.includes(val)) return false;
      if ('$ne' in condition && val === condition.$ne) return false;
      if ('$eq' in condition && val !== condition.$eq) return false;
      if ('$gt' in condition && !(val > condition.$gt)) return false;
      if ('$gte' in condition && !(val >= condition.$gte)) return false;
      if ('$lt' in condition && !(val < condition.$lt)) return false;
      if ('$lte' in condition && !(val <= condition.$lte)) return false;
    } else if (condition instanceof RegExp) {
      if (typeof val !== 'string' || !condition.test(val)) return false;
    } else {
      if (String(val) !== String(condition) && val !== condition) {
        return false;
      }
    }
  }
  return true;
};

const applyProjection = (doc, projection) => {
  if (!projection || !doc) return doc;
  const result = { ...doc };
  if (typeof projection === 'string') {
    const tokens = projection.trim().split(/\s+/).filter(Boolean);
    const excludes = tokens.filter((t) => t.startsWith('-')).map((t) => t.slice(1));
    const includes = tokens.filter((t) => !t.startsWith('-') && !t.startsWith('+'));
    if (includes.length > 0) {
      const picked = { _id: doc._id, id: doc._id };
      for (const field of includes) {
        if (field in doc) picked[field] = doc[field];
      }
      return picked;
    }
    for (const field of excludes) {
      delete result[field];
    }
    return result;
  }
  if (typeof projection === 'object') {
    const entries = Object.entries(projection);
    const hasInclude = entries.some(([k, v]) => k !== '_id' && v);
    if (hasInclude) {
      const picked = { _id: doc._id, id: doc._id };
      for (const [k, v] of entries) {
        if (v && k in doc) picked[k] = doc[k];
      }
      return picked;
    }
    for (const [k, v] of entries) {
      if (!v) delete result[k];
    }
  }
  return result;
};

const createSQLiteModel = (tableName, defaults = {}) => {
  const wrapDoc = (raw) => {
    if (!raw) return null;
    const doc = { ...raw };
    doc.toObject = () => {
      const plain = { ...doc };
      delete plain.toObject;
      delete plain.toJSON;
      delete plain.save;
      return plain;
    };
    doc.toJSON = doc.toObject;
    doc.save = async function () {
      const toStore = doc.toObject();
      if (!toStore._id) {
        toStore._id = crypto.randomBytes(12).toString('hex');
      }
      toStore.id = toStore._id;
      const stmt = db.prepare(
        `INSERT INTO ${tableName} (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data`
      );
      stmt.run(String(toStore._id), JSON.stringify(toStore));
      Object.assign(doc, toStore);
      return doc;
    };
    return doc;
  };

  const readAll = () => {
    const rows = db.prepare(`SELECT id, data FROM ${tableName}`).all();
    return rows.map((r) => JSON.parse(r.data));
  };

  const createQuery = (executor) => {
    const state = { projection: null, sortSpec: null, skipCount: 0, limitCount: null };
    const q = {
      select(proj) {
        state.projection = proj;
        return q;
      },
      sort(spec) {
        state.sortSpec = spec;
        return q;
      },
      skip(n) {
        state.skipCount = Number(n) || 0;
        return q;
      },
      limit(n) {
        state.limitCount = Number(n);
        return q;
      },
      lean() {
        return q;
      },
      populate() {
        return q;
      },
      async exec() {
        return executor(state);
      },
      then(resolve, reject) {
        return executor(state).then(resolve, reject);
      },
      catch(reject) {
        return executor(state).catch(reject);
      },
    };
    return q;
  };

  function Model(data = {}) {
    const merged = { ...defaults, ...data };
    if (!merged._id) merged._id = crypto.randomBytes(12).toString('hex');
    merged.id = merged._id;
    return wrapDoc(merged);
  }

  Model.find = (query = {}, projection = null) =>
    createQuery(async (state) => {
      let docs = readAll().filter((d) => matchesQuery(d, query));
      if (state.sortSpec && typeof state.sortSpec === 'object') {
        const entries = Object.entries(state.sortSpec);
        docs.sort((a, b) => {
          for (const [k, dir] of entries) {
            const av = getByPath(a, k);
            const bv = getByPath(b, k);
            if (av < bv) return dir < 0 ? 1 : -1;
            if (av > bv) return dir < 0 ? -1 : 1;
          }
          return 0;
        });
      }
      if (state.skipCount) docs = docs.slice(state.skipCount);
      if (state.limitCount !== null && state.limitCount >= 0) docs = docs.slice(0, state.limitCount);
      const proj = state.projection || projection;
      return docs.map((d) => wrapDoc(applyProjection(d, proj)));
    });

  Model.findOne = (query = {}, projection = null) =>
    createQuery(async (state) => {
      const found = readAll().find((d) => matchesQuery(d, query));
      if (!found) return null;
      return wrapDoc(applyProjection(found, state.projection || projection));
    });

  Model.findById = (id, projection = null) =>
    createQuery(async (state) => {
      if (!id) return null;
      const row = db.prepare(`SELECT data FROM ${tableName} WHERE id = ?`).get(String(id));
      if (!row) return null;
      return wrapDoc(applyProjection(JSON.parse(row.data), state.projection || projection));
    });

  Model.create = async (data) => {
    const doc = new Model(data);
    return doc.save();
  };

  Model.insertMany = async (items = []) => {
    const saved = [];
    for (const item of items) {
      saved.push(await Model.create(item));
    }
    return saved;
  };

  Model.findByIdAndUpdate = async (id, update = {}, options = {}) => {
    const row = db.prepare(`SELECT data FROM ${tableName} WHERE id = ?`).get(String(id));
    if (!row) return null;
    const doc = JSON.parse(row.data);
    const setData = update.$set ? update.$set : update;
    for (const [k, v] of Object.entries(setData)) {
      if (!k.startsWith('$')) setByPath(doc, k, v);
    }
    db.prepare(`UPDATE ${tableName} SET data = ? WHERE id = ?`).run(JSON.stringify(doc), String(id));
    return wrapDoc(options.new ? doc : JSON.parse(row.data));
  };

  Model.findOneAndUpdate = async (query = {}, update = {}, options = {}) => {
    const found = readAll().find((d) => matchesQuery(d, query));
    if (!found) return null;
    return Model.findByIdAndUpdate(found._id, update, options);
  };

  Model.findByIdAndDelete = async (id) => {
    const row = db.prepare(`SELECT data FROM ${tableName} WHERE id = ?`).get(String(id));
    if (!row) return null;
    db.prepare(`DELETE FROM ${tableName} WHERE id = ?`).run(String(id));
    return wrapDoc(JSON.parse(row.data));
  };

  Model.deleteOne = async (query = {}) => {
    const found = readAll().find((d) => matchesQuery(d, query));
    if (!found) return { deletedCount: 0 };
    db.prepare(`DELETE FROM ${tableName} WHERE id = ?`).run(String(found._id));
    return { deletedCount: 1 };
  };

  Model.countDocuments = async (query = {}) => {
    return readAll().filter((d) => matchesQuery(d, query)).length;
  };

  return Model;
};

module.exports = { db, DB_PATH, initSQLite, createSQLiteModel };
