/** Keep the large string module unevaluated until a showroom surface mounts. */
export function viewerHtml(session: string, hostOrigin = 'null') {
  if (!/^[a-zA-Z0-9-]{8,80}$/.test(session)) throw new Error('Invalid viewer session');
  const { html } = require('../../assets/characters/viewer.json') as { html: string };
  return html.replace('__SESSION_TOKEN__', session).replace('__HOST_ORIGIN__', JSON.stringify(hostOrigin).replace(/</g, '\\u003c'));
}
