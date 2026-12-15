import { timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { CharacterPublisher } from './service.mjs';
import { R2Store } from './r2-store.mjs';
import { PublishError, ensure, verifyAsset } from './policy.mjs';

const response = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
});
function sameSecret(actual, expected) {
  if (typeof expected !== 'string' || expected.length < 32 || typeof actual !== 'string') return false;
  const a = Buffer.from(actual), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
async function bodyJson(request) {
  ensure(request.headers.get('Content-Type')?.split(';')[0] === 'application/json', 'CONTENT_TYPE', 'Expected application/json', 415);
  const reader = request.body?.getReader(); ensure(reader, 'BODY_REQUIRED', 'A JSON request body is required');
  let length = 0; const chunks = [];
  try {
    while (true) { const { value, done } = await reader.read(); if (done) break; length += value.byteLength; ensure(length <= 256 * 1024, 'BODY_TOO_LARGE', 'Request body exceeds 256 KiB', 413); chunks.push(Buffer.from(value)); }
  } finally { await reader.cancel().catch(() => {}); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new PublishError('JSON_INVALID', 'Malformed request JSON'); }
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url), pathname = url.pathname;
      const publicHeaders = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'ETag, Content-Length' };
      const assetMatch = /^\/objects\/([a-f0-9]{64})\.(json|png|glb)$/.exec(pathname);
      const channelMatch = /^\/channels\/(stable|preview)\.json$/.exec(pathname);
      if ((assetMatch || channelMatch) && ['GET', 'HEAD'].includes(request.method)) {
        const assets = new R2Store(env.CHARACTER_ASSETS), control = new R2Store(env.CHARACTER_CONTROL);
        if (channelMatch) {
          const head = await new CharacterPublisher({ assets, control }).head(channelMatch[1]);
          if (!head.commit) return response({ code: 'NOT_FOUND' }, 404, publicHeaders);
          return new Response(request.method === 'HEAD' ? null : JSON.stringify(head.commit.pointer), { headers: {
            ...publicHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ETag: `"${head.etag}"`, 'X-Content-Type-Options': 'nosniff' } });
        }
        const item = await assets.get(pathname.slice(1));
        if (!item) return response({ code: 'NOT_FOUND' }, 404, publicHeaders);
        const mediaType = { json: 'application/json', png: 'image/png', glb: 'model/gltf-binary' }[assetMatch[2]];
        verifyAsset({ path: pathname.slice(1), sha256: assetMatch[1], bytes: item.bytes.length, mediaType }, item.bytes);
        const headers = { ...publicHeaders, 'Content-Type': mediaType, 'Cache-Control': 'public, max-age=31536000, immutable',
          ETag: `"${assetMatch[1]}"`, 'Content-Length': String(item.bytes.length), 'X-Content-Type-Options': 'nosniff' };
        if (request.headers.get('If-None-Match') === headers.ETag) { delete headers['Content-Length']; return new Response(null, { status: 304, headers }); }
        return new Response(request.method === 'HEAD' ? null : item.bytes, { headers });
      }
      if (!pathname.startsWith('/v1/')) return response({ code: 'NOT_FOUND' }, 404);
      // No production write path is enabled in Step 3. Separate infrastructure must
      // be explicitly provisioned/reviewed before this staging-only adapter is used.
      ensure(env.DEPLOYMENT_ENVIRONMENT === 'staging', 'STAGING_NOT_CONFIGURED', 'Isolated staging is not configured; production writes are disabled', 503);
      ensure(url.protocol === 'https:', 'HTTPS_REQUIRED', 'Publishing requires HTTPS', 403);
      ensure(env.PUBLISHER_TOKEN && env.APPROVER_TOKEN && env.PUBLISHER_TOKEN !== env.APPROVER_TOKEN &&
        env.PUBLISHER_TOKEN.length >= 32 && env.APPROVER_TOKEN.length >= 32, 'AUTH_NOT_CONFIGURED', 'Distinct publisher and approver secrets are required', 503);
      const header = request.headers.get('Authorization');
      const bearer = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
      const approver = sameSecret(bearer, env.APPROVER_TOKEN), publisher = sameSecret(bearer, env.PUBLISHER_TOKEN);
      ensure(publisher || approver, 'UNAUTHORIZED', 'Publishing authorization rejected', 403);
      const principal = { id: approver ? 'staging-approver' : 'staging-publisher', roles: approver ? ['publisher', 'approver'] : ['publisher'] };
      const service = new CharacterPublisher({ assets: new R2Store(env.CHARACTER_ASSETS), control: new R2Store(env.CHARACTER_CONTROL) });
      const status = /^\/v1\/status\/(stable|preview)$/.exec(pathname);
      if (request.method === 'GET' && status) return response({ environment: 'staging', service: 'nudel-character-publisher', ...await service.head(status[1]) });
      const history = /^\/v1\/history\/(stable|preview)$/.exec(pathname);
      if (request.method === 'GET' && history) return response(await service.history(history[1]));
      const preview = /^\/v1\/preview\/([a-z][a-z0-9-]{0,63})$/.exec(pathname);
      if (request.method === 'GET' && preview) return response(await service.preview(principal, preview[1]));
      ensure(request.method === 'POST', 'METHOD_NOT_ALLOWED', 'Unsupported publishing method', 405);
      const body = await bodyJson(request);
      if (pathname === '/v1/assets') {
        ensure(publisher, 'UNAUTHORIZED', 'Publisher credential required', 403);
        ensure(typeof body.base64 === 'string' && /^[A-Za-z0-9+/]*={0,2}$/.test(body.base64), 'INVALID_ASSET', 'Expected base64 asset bytes');
        return response(await service.uploadAsset(principal, body.ref, Buffer.from(body.base64, 'base64')));
      }
      if (pathname === '/v1/stage' || pathname === '/v1/rollback') {
        ensure(publisher, 'UNAUTHORIZED', 'Publisher credential required', 403);
        return response(await (pathname.endsWith('rollback') ? service.stageRollback(principal, body) : service.stage(principal, body)));
      }
      if (pathname === '/v1/approve' || pathname === '/v1/promote') {
        ensure(approver, 'UNAUTHORIZED', 'Approver credential required', 403);
        return response(await (pathname.endsWith('approve') ? service.approve(principal, body.jobId, body.catalogSha256) : service.promote(principal, body.jobId)));
      }
      return response({ code: 'NOT_FOUND' }, 404);
    } catch (error) {
      // Do not return request bodies, headers, tokens, provider exceptions or stack traces.
      if (error instanceof PublishError) return response({ code: error.code, message: error.message }, error.status);
      if (error instanceof TypeError || error instanceof SyntaxError) return response({ code: 'VALIDATION_FAILED', message: 'Asset or catalog schema validation failed' }, 400);
      return response({ code: 'STORAGE_UNAVAILABLE', message: 'Publishing storage operation failed; catalog was not acknowledged as promoted' }, 503);
    }
  },
};
