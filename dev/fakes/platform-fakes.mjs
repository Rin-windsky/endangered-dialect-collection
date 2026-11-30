// 无云端凭据的测试替身：最小平台数据库客户端语义（select/eq/order/limit/insert/insertIfAbsent/update）。
export function createFakeDatabaseClient() {
  const tables = new Map();

  function table(name) {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name);
  }

  function project(row, fields) {
    if (!fields || fields === '*') return structuredClone(row);
    const result = {};
    for (const column of fields.split(',').map((item) => item.trim())) {
      result[column] = row[column] ?? null;
    }
    return structuredClone(result);
  }

  function compare(left, right) {
    if (left === right) return 0;
    if (left === null || left === undefined) return -1;
    if (right === null || right === undefined) return 1;
    return left < right ? -1 : 1;
  }

  class Query {
    constructor(name) {
      this.name = name;
      this.filters = [];
      this.orderBy = null;
      this.max = null;
      this.op = null;
      this.payload = null;
      this.conflict = null;
      this.fields = '*';
    }

    select(fields = '*') {
      this.fields = fields;
      return this;
    }

    eq(column, value) {
      this.filters.push([column, value]);
      return this;
    }

    order(column, { ascending = true } = {}) {
      this.orderBy = { column, ascending };
      return this;
    }

    limit(value) {
      this.max = value;
      return this;
    }

    insert(row) {
      this.op = 'insert';
      this.payload = structuredClone(row);
      return this;
    }

    insertIfAbsent(row, { onConflict } = {}) {
      this.op = 'insertIfAbsent';
      this.payload = structuredClone(row);
      this.conflict = onConflict;
      return this;
    }

    update(patch) {
      this.op = 'update';
      this.payload = structuredClone(patch);
      return this;
    }

    matches(row) {
      return this.filters.every(([column, value]) => row[column] === value);
    }

    run() {
      const rows = table(this.name);

      if (this.op === 'insert' || this.op === 'insertIfAbsent') {
        if (this.op === 'insertIfAbsent' && this.conflict) {
          const columns = this.conflict.split(',').map((item) => item.trim());
          const exists = rows.some((row) => columns.every((c) => row[c] === this.payload[c]));
          if (exists) return { data: [], error: null };
        }
        rows.push(this.payload);
        return { data: [project(this.payload, this.fields)], error: null };
      }

      if (this.op === 'update') {
        const updated = [];
        for (const row of rows) {
          if (!this.matches(row)) continue;
          Object.assign(row, this.payload);
          updated.push(project(row, this.fields));
        }
        return { data: updated, error: null };
      }

      let selected = rows.filter((row) => this.matches(row));
      if (this.orderBy) {
        const { column, ascending } = this.orderBy;
        selected = [...selected].sort((a, b) => {
          const order = compare(a[column], b[column]);
          return ascending ? order : -order;
        });
      }
      if (this.max !== null) selected = selected.slice(0, this.max);
      return { data: selected.map((row) => project(row, this.fields)), error: null };
    }

    then(resolve, reject) {
      try {
        resolve(this.run());
      } catch (error) {
        reject(error);
      }
    }
  }

  return {
    tables,
    from(name) {
      return new Query(name);
    },
  };
}

export function createFakeStorage() {
  const objects = new Map();
  const location = (bucket, key) => `${bucket}/${key}`;

  return {
    objects,
    put(bucket, key, bytes, contentType) {
      objects.set(location(bucket, key), { bytes, contentType });
    },
    async createSignedUploadUrl(bucket, key) {
      return { uploadUrl: `https://storage.test/upload/${encodeURIComponent(location(bucket, key))}`, token: '' };
    },
    async headObject(bucket, key) {
      const found = objects.get(location(bucket, key));
      if (!found) return null;
      return { sizeBytes: found.bytes.byteLength, mimeType: found.contentType };
    },
    async createSignedDownloadUrl(bucket, key) {
      return `https://storage.test/download/${encodeURIComponent(location(bucket, key))}`;
    },
    async copyObject(source, dest) {
      const found = objects.get(location(source.bucket, source.key));
      if (!found) throw new Error('storage_source_missing');
      objects.set(location(dest.bucket, dest.key), {
        bytes: new Uint8Array(found.bytes),
        contentType: found.contentType,
      });
    },
    async deleteObject(bucket, key) {
      objects.delete(location(bucket, key));
    },
    getPublicUrl(key) {
      return `/functions/v1/app/media/${key.split('/').map((segment) => encodeURIComponent(segment)).join('/')}`;
    },
  };
}
