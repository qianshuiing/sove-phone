import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_PROXY_BODY_BYTES = 12 * 1024 * 1024; // 12 MB
const UPSTREAM_TIMEOUT_MS = 120_000;

const ALLOWED_UPSTREAM_HEADERS = new Set([
  'accept',
  'authorization',
  'content-type',
  'x-api-key',
  'x-goog-api-key',
  'anthropic-version',
  'anthropic-beta',
  'http-referer',
  'x-title',
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = (num << 8) | n;
  }
  return num >>> 0;
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const num = ipv4ToInt(ip);
  if (num === null) return true;
  const first = (num >>> 24) & 0xff;
  const second = (num >>> 16) & 0xff;

  if (first === 0) return true; // 0.0.0.0/8
  if (first === 10) return true; // 10.0.0.0/8
  if (first === 100 && second >= 64 && second <= 127) return true; // 100.64.0.0/10 CGNAT
  if (first === 127) return true; // 127.0.0.0/8 loopback
  if (first === 169 && second === 254) return true; // 169.254.0.0/16 link-local / metadata
  if (first === 172 && second >= 16 && second <= 31) return true; // 172.16.0.0/12
  if (first === 192 && second === 0 && ((num >>> 8) & 0xff) === 0) return true; // 192.0.0.0/24
  if (first === 192 && second === 0 && ((num >>> 8) & 0xff) === 2) return true; // 192.0.2.0/24
  if (first === 192 && second === 168) return true; // 192.168.0.0/16
  if (first === 198 && (second === 18 || second === 19)) return true; // 198.18.0.0/15
  if (first >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.trim().toLowerCase();
  if (!ip) return true;

  const ipType = net.isIP(ip);
  if (ipType === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (ipType === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrReservedIpv4(mapped);
      }
    }
    // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
    if (/^(fc|fd|fe[89ab]|ff)/i.test(ip)) return true;
    return false;
  }
  return true;
}

function isBlockedHostname(hostnameRaw: string): boolean {
  const hostname = hostnameRaw.trim().toLowerCase().replace(/\.$/, '');
  if (!hostname) return true;
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.arpa') ||
    hostname === 'metadata' ||
    hostname === 'metadata.google.internal'
  ) {
    return true;
  }
  if (net.isIP(hostname)) {
    return isPrivateOrReservedIp(hostname);
  }
  return false;
}

async function assertSafeUpstreamUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || rawUrl.length > 2048) {
    throw new Error('目标接口地址无效或过长');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('目标接口地址格式不正确');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('仅支持 http 或 https 协议地址');
  }
  if (parsed.username || parsed.password) {
    throw new Error('接口地址不能包含内嵌账号密码');
  }
  const cleanHost = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHostname(cleanHost)) {
    throw new Error('安全策略拦截：本地或内网地址请切换为“浏览器直连”模式访问');
  }

  try {
    const records = await dns.lookup(cleanHost, { all: true });
    if (records.length === 0) {
      throw new Error('域名解析失败，请检查接口域名是否有效');
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error('安全策略拦截：目标域名解析到了内网或保留 IP');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('安全策略拦截')) {
      throw err;
    }
    throw new Error('域名 DNS 解析失败，请检查接口域名是否有效');
  }

  return parsed;
}

async function fetchUpstreamWithSafeRedirects(
  initialUrl: URL,
  init: RequestInit
): Promise<globalThis.Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= 2; hop += 1) {
    const response = await fetch(currentUrl.toString(), {
      ...init,
      redirect: 'manual',
    });

    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.get('location')
    ) {
      const nextRaw = new URL(
        response.headers.get('location')!,
        currentUrl.toString()
      ).toString();
      currentUrl = await assertSafeUpstreamUrl(nextRaw);
      continue;
    }
    return response;
  }
  throw new Error('上游接口重定向次数过多');
}

async function handleApiProxy(req: Request, res: Response): Promise<void> {
  if (req.header('x-requested-with') !== 'MiniPhoneClient') {
    res.status(403).json({
      error: { message: '拒绝未经授权的代理调用' },
    });
    return;
  }

  const method = req.method.toUpperCase();
  if (method !== 'GET' && method !== 'POST' && method !== 'HEAD') {
    res.status(405).json({
      error: { message: `不支持的请求方法: ${method}` },
    });
    return;
  }

  const rawTarget = (req.header('x-proxy-target') || '').trim();
  let safeUrl: URL;
  try {
    safeUrl = await assertSafeUpstreamUrl(rawTarget);
  } catch (err) {
    res.status(400).json({
      error: {
        message: err instanceof Error ? err.message : '目标地址校验失败',
      },
    });
    return;
  }

  const forwardHeaders: Record<string, string> = {};
  for (const [key, val] of Object.entries(req.headers)) {
    const lower = key.toLowerCase();
    if (!ALLOWED_UPSTREAM_HEADERS.has(lower)) continue;
    if (typeof val === 'string' && val.trim()) {
      forwardHeaders[lower] = val;
    } else if (Array.isArray(val) && val.length > 0) {
      forwardHeaders[lower] = val.join(', ');
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  req.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const bodyBuffer =
      hasBody && Buffer.isBuffer(req.body) && req.body.length > 0
        ? req.body
        : undefined;

    const upstreamRes = await fetchUpstreamWithSafeRedirects(safeUrl, {
      method,
      headers: forwardHeaders,
      body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
      signal: controller.signal,
    });

    res.status(upstreamRes.status);
    const passthroughContentType = upstreamRes.headers.get('content-type');
    if (passthroughContentType) {
      res.setHeader('Content-Type', passthroughContentType);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Accel-Buffering', 'no');

    if (!upstreamRes.body) {
      const text = await upstreamRes.text();
      res.send(text);
      return;
    }

    const nodeStream = Readable.fromWeb(
      upstreamRes.body as unknown as import('node:stream/web').ReadableStream
    );
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({ error: { message: '上游数据流读取中断' } });
      } else if (!res.writableEnded) {
        res.end();
      }
    });
    nodeStream.pipe(res);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    if (!res.headersSent) {
      res.status(isAbort ? 504 : 502).json({
        error: {
          message: isAbort
            ? `连接上游接口超时（已等待 ${Math.round(UPSTREAM_TIMEOUT_MS / 1000)} 秒）`
            : `中转转发请求失败：${err instanceof Error ? err.message : '无法连接目标服务器'}`,
        },
      });
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function createServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.all(
    '/api/proxy',
    express.raw({ type: '*/*', limit: MAX_PROXY_BODY_BYTES }),
    (req, res) => {
      void handleApiProxy(req, res);
    }
  );

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
