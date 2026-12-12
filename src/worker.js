import { handleApi } from './api.js';

const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

export function createApp(readAsset) {
  return {
    async fetch(request, env) {
      const { pathname } = new URL(request.url);
      if (pathname.startsWith('/api/')) return handleApi(request, env);
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Phương thức không được hỗ trợ.', { status: 405, headers: { Allow: 'GET, HEAD' } });
      const isAsset = pathname.startsWith('/assets/');
      const asset = readAsset(isAsset ? pathname : '/index.html');
      if (!asset) return new Response('Không tìm thấy tệp.', { status: 404 });
      return new Response(request.method === 'HEAD' ? null : asset.body, {
        headers: {
          ...securityHeaders,
          'Content-Type': asset.type,
          'Cache-Control': isAsset ? 'public, max-age=300' : 'no-cache',
        },
      });
    },
  };
}
