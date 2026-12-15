import { sha256, encodeJson } from '../../scripts/lib/character-release.mjs';
import { validateChannel } from '../../packages/runub-characters/src/catalog.mjs';
import { POLICY_VERSION, authorize, ensure, verifyAsset, validatePublishedGraph } from './policy.mjs';

const decode = value => JSON.parse(Buffer.from(value).toString('utf8'));
const equal = (a, b) => encodeJson(a).equals(encodeJson(b));
const jobKey = id => { ensure(typeof id === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(id), 'INVALID_JOB_ID', 'Use a stable lowercase publishing request ID'); return `jobs/${id}.json`; };
const channelKey = channel => { ensure(['preview', 'stable'].includes(channel), 'INVALID_CHANNEL', 'Unknown publication channel'); return `heads/${channel}.json`; };

export class CharacterPublisher {
  constructor({ assets, control }) { this.assets = assets; this.control = control; }
  async immutable(store, key, bytes) {
    const inserted = await store.putIfAbsent(key, bytes);
    const existing = await store.get(key);
    ensure(existing && Buffer.from(existing.bytes).equals(Buffer.from(bytes)), 'IMMUTABLE_CONFLICT', 'Existing immutable object has different or missing bytes', 409);
    return inserted;
  }
  async head(channel) {
    const stored = await this.control.get(channelKey(channel));
    if (!stored) return { etag: null, commitHash: null, commit: null };
    const { commitHash } = decode(stored.bytes);
    ensure(/^[a-f0-9]{64}$/.test(commitHash), 'CONTROL_CORRUPT', 'Invalid channel head');
    const record = await this.control.get(`commits/${commitHash}.json`);
    ensure(record && sha256(record.bytes) === commitHash, 'CONTROL_CORRUPT', 'Channel commit is missing or corrupt');
    const commit = decode(record.bytes); validateChannel(commit.pointer);
    ensure(commit.pointer.channel === channel, 'CONTROL_CORRUPT', 'Channel commit belongs to another channel');
    return { etag: stored.etag, commitHash, commit };
  }
  async history(channel) {
    const result = []; let hash = (await this.head(channel)).commitHash;
    const visited = new Set();
    while (hash) {
      ensure(/^[a-f0-9]{64}$/.test(hash) && !visited.has(hash) && visited.size < 10000, 'CONTROL_CORRUPT', 'Invalid publication history'); visited.add(hash);
      const record = await this.control.get(`commits/${hash}.json`);
      ensure(record && sha256(record.bytes) === hash, 'CONTROL_CORRUPT', 'Publication history is missing or corrupt');
      const commit = decode(record.bytes); result.push({ hash, ...commit }); hash = commit.previousCommit;
    }
    return result;
  }
  async uploadAsset(principal, ref, bytes) {
    authorize(principal, 'publisher'); verifyAsset(ref, bytes);
    return { created: await this.immutable(this.assets, ref.path, bytes) };
  }
  async graph(ref) { return validatePublishedGraph(ref, async key => (await this.assets.get(key))?.bytes); }
  async stage(principal, request, suppliedAssets) {
    authorize(principal, 'publisher'); jobKey(request.jobId); channelKey(request.channel);
    ensure(request.expectedEtag === null || typeof request.expectedEtag === 'string' && /^[a-f0-9]{32,64}$/.test(request.expectedEtag), 'EXPECTED_VERSION_REQUIRED', 'An explicit expected channel ETag or null is required');
    const operation = request.operation ?? 'publish'; ensure(['publish', 'rollback'].includes(operation), 'INVALID_OPERATION', 'Unsupported publishing operation');
    const specification = { jobId: request.jobId, channel: request.channel, expectedEtag: request.expectedEtag,
      catalog: request.catalog, policyVersion: POLICY_VERSION, operation, rollbackTarget: request.rollbackTarget ?? null };
    const requestHash = sha256(encodeJson(specification));
    const existing = await this.control.get(jobKey(request.jobId));
    if (existing) { const job = decode(existing.bytes); ensure(job.requestHash === requestHash, 'DUPLICATE_REQUEST_CONFLICT', 'This request ID already describes a different release', 409); return { ...job, duplicate: true }; }
    const base = await this.head(request.channel);
    ensure(base.etag === request.expectedEtag, 'CATALOG_CONFLICT', 'Catalog changed; rebase and review a new request', 409);
    if (operation === 'rollback') {
      const target = (await this.history(request.channel)).find(commit => commit.hash === request.rollbackTarget);
      ensure(target && equal(target.pointer.catalog, request.catalog), 'INVALID_ROLLBACK', 'Rollback must target a previous committed catalog');
    }
    // Validate the complete local graph before the first upload. Remote callers upload
    // separately, then stage by root; they still cannot expose it until all checks pass.
    if (suppliedAssets) {
      const graph = await validatePublishedGraph(request.catalog, async key => suppliedAssets.get(key)?.bytes);
      ensure(graph.assets.size === suppliedAssets.size, 'UNREFERENCED_ASSET', 'Release includes unreferenced assets');
      for (const { ref, bytes } of graph.assets.values()) await this.uploadAsset(principal, ref, bytes);
    }
    const checked = await this.graph(request.catalog);
    const previous = base.commit ? await this.graph(base.commit.pointer.catalog) : null;
    const old = new Map(previous?.summaries.map(entry => [entry.characterId, entry]) ?? []);
    const current = new Map(checked.summaries.map(entry => [entry.characterId, entry]));
    const changes = { added: [], updated: [], removed: [] };
    for (const entry of current.values()) { if (!old.has(entry.characterId)) changes.added.push(entry.characterId); else if (old.get(entry.characterId).assetVersion !== entry.assetVersion) changes.updated.push(entry.characterId); }
    for (const id of old.keys()) if (!current.has(id)) changes.removed.push(id);
    ensure(operation === 'rollback' || !changes.removed.length, 'CHARACTER_REMOVAL_BLOCKED', 'Normal publication must retain existing identities; merge the draft with the current catalog');
    const job = { ...specification, requestHash, validationDigest: checked.validationDigest, report: checked.report,
      changes, previousCommit: base.commitHash, stagedBy: principal.id };
    await this.immutable(this.control, jobKey(request.jobId), encodeJson(job));
    return job;
  }
  async preview(principal, jobId) {
    authorize(principal, 'publisher'); const item = await this.control.get(jobKey(jobId)); ensure(item, 'JOB_NOT_FOUND', 'Publishing request not found', 404);
    const job = decode(item.bytes), checked = await this.graph(job.catalog);
    ensure(checked.validationDigest === job.validationDigest && job.policyVersion === POLICY_VERSION, 'VALIDATION_CHANGED', 'Restage this release under the current policy');
    return { ...job, jobHash: sha256(item.bytes), characters: checked.summaries, approval: !!await this.control.get(`approvals/${jobId}.json`) };
  }
  async approve(principal, jobId, catalogSha256) {
    authorize(principal, 'approver');
    const record = await this.control.get(jobKey(jobId)); ensure(record, 'JOB_NOT_FOUND', 'Publishing request not found', 404);
    const job = decode(record.bytes);
    ensure(catalogSha256 === job.catalog.sha256, 'APPROVAL_MISMATCH', 'Approval must name the exact reviewed catalog SHA-256');
    const checked = await this.graph(job.catalog);
    ensure(checked.validationDigest === job.validationDigest && job.policyVersion === POLICY_VERSION, 'VALIDATION_CHANGED', 'Release validation no longer matches');
    ensure((await this.head(job.channel)).etag === job.expectedEtag, 'CATALOG_CONFLICT', 'Catalog changed since preview; restage and review', 409);
    const approval = { jobHash: sha256(record.bytes), catalogSha256, validationDigest: job.validationDigest, approvedBy: principal.id };
    const previous = await this.control.get(`approvals/${jobId}.json`);
    if (previous) { const existing = decode(previous.bytes); ensure(existing.jobHash === approval.jobHash, 'APPROVAL_MISMATCH', 'Approval belongs to another release'); return existing; }
    await this.immutable(this.control, `approvals/${jobId}.json`, encodeJson(approval)); return approval;
  }
  async promote(principal, jobId) {
    authorize(principal, 'approver');
    const record = await this.control.get(jobKey(jobId)); ensure(record, 'JOB_NOT_FOUND', 'Publishing request not found', 404);
    const job = decode(record.bytes);
    const already = (await this.history(job.channel)).find(commit => commit.jobId === jobId);
    if (already) return { duplicate: true, commitHash: already.hash, pointer: already.pointer };
    const approvalRecord = await this.control.get(`approvals/${jobId}.json`);
    ensure(approvalRecord, 'APPROVAL_REQUIRED', 'Explicit approval of the staged catalog is required', 403);
    const approval = decode(approvalRecord.bytes);
    ensure(approval.jobHash === sha256(record.bytes) && approval.catalogSha256 === job.catalog.sha256 && approval.validationDigest === job.validationDigest,
      'APPROVAL_MISMATCH', 'Approval does not match this immutable release', 403);
    const checked = await this.graph(job.catalog);
    ensure(checked.validationDigest === job.validationDigest && job.policyVersion === POLICY_VERSION, 'VALIDATION_CHANGED', 'Release failed final validation');
    const current = await this.head(job.channel);
    ensure(current.etag === job.expectedEtag && current.commitHash === job.previousCommit, 'CATALOG_CONFLICT', 'Another publication won; rebase and reapprove', 409);
    const pointer = validateChannel({ schemaVersion: 2, channel: job.channel, generation: (current.commit?.pointer.generation ?? 0) + 1, catalog: job.catalog });
    const commit = { pointer, previousCommit: current.commitHash, jobId, operation: job.operation, approvedBy: approval.approvedBy, validationDigest: job.validationDigest };
    const bytes = encodeJson(commit), commitHash = sha256(bytes);
    await this.immutable(this.control, `commits/${commitHash}.json`, bytes);
    const success = await this.control.cas(channelKey(job.channel), current.etag, encodeJson({ commitHash }));
    if (!success) {
      const completed = (await this.history(job.channel)).find(item => item.jobId === jobId);
      if (completed) return { duplicate: true, commitHash: completed.hash, pointer: completed.pointer };
      ensure(false, 'CATALOG_CONFLICT', 'Concurrent publication rejected atomically', 409);
    }
    return { duplicate: false, commitHash, pointer };
  }
  async stageRollback(principal, { jobId, channel, expectedEtag, targetCommit }) {
    authorize(principal, 'publisher'); const target = (await this.history(channel)).find(commit => commit.hash === targetCommit);
    ensure(target, 'INVALID_ROLLBACK', 'Target is not in this channel history');
    return this.stage(principal, { jobId, channel, expectedEtag, catalog: target.pointer.catalog, operation: 'rollback', rollbackTarget: targetCommit });
  }
}
