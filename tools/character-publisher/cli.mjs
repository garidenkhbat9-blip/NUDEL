import path from 'node:path';
import { createServer } from 'node:http';
import { CharacterPublisher } from './service.mjs';
import { FileStore } from './stores.mjs';
import { loadRelease, writeRelease, mergeRelease } from './release-io.mjs';
import { ensure, PublishError, verifyAsset } from './policy.mjs';

const [command, ...args] = process.argv.slice(2), flags = {};
for (let i = 0; i < args.length; i++) { ensure(args[i].startsWith('--'), 'ARGUMENT', 'Use named CLI arguments'); const key = args[i].slice(2); flags[key] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true; }
const required = key => { ensure(typeof flags[key] === 'string', 'ARGUMENT', `--${key} is required`); return flags[key]; };
const principal = { id: 'authorized-local-cli', roles: ['publisher', 'approver'] };
const mutating = ['stage', 'approve', 'promote', 'rollback'].includes(command);
const channel = flags.channel ?? 'preview';
const expected = () => required('expected-etag') === 'absent' ? null : required('expected-etag');

try {
  if (command === 'validate' || command === 'dry-run') {
    const release = await loadRelease(required('release'));
    console.log(JSON.stringify({ ...release.report, validationDigest: release.validationDigest, catalog: release.pointer.catalog, uploaded: false }, null, 2));
  } else if (command === 'merge') {
    const release = await mergeRelease(await loadRelease(required('base')), await loadRelease(required('addition')), required('release-id'));
    await writeRelease(required('out'), release); console.log(JSON.stringify({ output: flags.out, ...release.report, uploaded: false }));
  } else {
    let service, remote;
    if (flags.remote) {
      const url = new URL(required('remote'));
      ensure(url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash && url.pathname === '/' && !url.hostname.endsWith('nudel-map.pages.dev'), 'REMOTE_TARGET', 'Use an approved isolated HTTPS character-service origin, never the map');
      if (mutating) ensure(flags['allow-staging-write'] === true, 'STAGING_OPT_IN_REQUIRED', 'Remote writes require --allow-staging-write after owner approval');
      const token = ['approve', 'promote'].includes(command) ? process.env.NUDEL_APPROVE_TOKEN : process.env.NUDEL_PUBLISH_TOKEN;
      ensure(typeof token === 'string' && token.length >= 32, 'AUTH_NOT_CONFIGURED', 'Set the appropriate publisher/approver service secret in the trusted CLI environment');
      remote = async (route, body) => {
        const result = await fetch(new URL(route, url), { method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(30000),
          headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
        const data = await result.json(); if (!result.ok) throw new PublishError(data.code || 'REMOTE_ERROR', data.message || 'Remote publishing request failed', result.status); return data;
      };
      const status = await remote(`/v1/status/${channel}`);
      ensure(status.environment === 'staging' && status.service === 'nudel-character-publisher', 'REMOTE_TARGET', 'Endpoint is not the verified staging character service');
    } else {
      const root = path.resolve(required('store'));
      ensure(!root.includes('NUDEL-map'), 'STORE_TARGET', 'Do not use the map project as publishing storage');
      service = new CharacterPublisher({ assets: new FileStore(path.join(root, 'assets')), control: new FileStore(path.join(root, 'control')) });
    }
    let result;
    if (command === 'status') result = remote ? await remote(`/v1/status/${channel}`) : await service.head(channel);
    else if (command === 'history') result = remote ? await remote(`/v1/history/${channel}`) : await service.history(channel);
    else if (command === 'stage') {
      const release = await loadRelease(required('release'));
      const request = { jobId: required('job'), channel, expectedEtag: expected(), catalog: release.pointer.catalog };
      if (remote) {
        for (const object of release.assets.values()) await remote('/v1/assets', { ref: object.ref, base64: object.bytes.toString('base64') });
        result = await remote('/v1/stage', request);
      } else result = await service.stage(principal, request, release.assets);
    } else if (command === 'preview') result = remote ? await remote(`/v1/preview/${required('job')}`) : await service.preview(principal, required('job'));
    else if (command === 'approve') {
      const jobId = required('job'), catalogSha256 = required('catalog-sha');
      result = remote ? await remote('/v1/approve', { jobId, catalogSha256 }) : await service.approve(principal, jobId, catalogSha256);
    } else if (command === 'promote') {
      const jobId = required('job'); result = remote ? await remote('/v1/promote', { jobId }) : await service.promote(principal, jobId);
    } else if (command === 'rollback') {
      const request = { jobId: required('job'), channel, expectedEtag: expected(), targetCommit: required('target-commit') };
      result = remote ? await remote('/v1/rollback', request) : await service.stageRollback(principal, request);
    } else if (command === 'serve') {
      ensure(!remote, 'LOCAL_ONLY', 'The read-only server is a local CLI feature');
      const port = flags.port ? Number(flags.port) : 5188; ensure(Number.isInteger(port) && port >= 0 && port <= 65535, 'PORT', 'Invalid port');
      const server = createServer(async (request, reply) => {
        try {
          ensure(request.method === 'GET' || request.method === 'HEAD', 'READ_ONLY', 'Local HTTP endpoint is read-only', 405);
          const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
          const match = /^\/channels\/(stable|preview)\.json$/.exec(pathname);
          let bytes, mediaType = 'application/json', cacheControl = 'no-store';
          if (match) { const head = await service.head(match[1]); ensure(head.commit, 'NOT_FOUND', 'No published local channel', 404); bytes = Buffer.from(JSON.stringify(head.commit.pointer)); }
          else {
            const object = /^\/objects\/([a-f0-9]{64})\.(json|png|glb)$/.exec(pathname); ensure(object, 'NOT_FOUND', 'Unknown public asset', 404);
            const stored = await service.assets.get(pathname.slice(1)); ensure(stored, 'NOT_FOUND', 'Asset not found', 404);
            bytes = stored.bytes; mediaType = { json: 'application/json', png: 'image/png', glb: 'model/gltf-binary' }[object[2]];
            verifyAsset({ path: pathname.slice(1), sha256: object[1], bytes: bytes.length, mediaType }, bytes); cacheControl = 'public, max-age=31536000, immutable';
          }
          reply.writeHead(200, { 'Content-Type': mediaType, 'Content-Length': bytes.length, 'Cache-Control': cacheControl, 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' }); reply.end(request.method === 'HEAD' ? undefined : bytes);
        } catch (error) { reply.writeHead(error.status || 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); reply.end(JSON.stringify({ code: error.code || 'READ_FAILED' })); }
      });
      await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
      console.log(JSON.stringify({ readOnlyCatalogUrl: `http://127.0.0.1:${server.address().port}/channels/preview.json`, cloudflareModified: false }));
    } else throw new PublishError('COMMAND', 'Commands: validate, dry-run, merge, status, stage, preview, approve, promote, rollback, history, serve');
    if (result) console.log(JSON.stringify(result, null, 2));
  }
} catch (error) {
  console.error(JSON.stringify({ code: error.code || 'PUBLISH_FAILED', message: error instanceof PublishError ? error.message : 'Operation failed; inspect local files/setup. No secrets or provider details are logged.' }));
  process.exitCode = 1;
}
