const ALLOWED_COUNTRIES = new Set(['AE', 'AM']);

const FORBIDDEN_HTML = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>访问受限 - 金铲铲杂货铺</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #fdf9ee;
        color: #1f1b14;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", Arial, sans-serif;
        padding: 20px;
        box-sizing: border-box;
      }
      .card {
        max-width: 420px;
        width: 100%;
        background: #ffffff;
        border-radius: 20px;
        padding: 32px 24px;
        text-align: center;
        box-shadow: 0 10px 30px rgba(72, 48, 0, 0.08);
      }
      .badge {
        display: inline-block;
        padding: 4px 12px;
        border-radius: 99px;
        background: #fff3d6;
        color: #8f5000;
        font-size: 12px;
        font-weight: 700;
        margin-bottom: 14px;
      }
      h1 {
        margin: 0 0 10px;
        font-size: 20px;
        font-weight: 800;
      }
      p {
        margin: 0;
        font-size: 14px;
        line-height: 1.65;
        color: #6b6154;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="badge">403 · 区域访问限制</div>
      <h1>当前地区暂不支持访问</h1>
      <p>金铲铲杂货铺目前仅对阿联酋（迪拜）及亚美尼亚地区 IP 开放访问，其他地区 IP 已禁止访问。</p>
    </main>
  </body>
</html>`;

export const onRequest: PagesFunction = async (context) => {
  const url = new URL(context.request.url);
  const cfCountry =
    (context.request.cf as { country?: string } | undefined)?.country ||
    context.request.headers.get('CF-IPCountry') ||
    '';
  const country = cfCountry.trim().toUpperCase();

  // 本地 wrangler 开发环境无 CF 国家头时放行，线上所有请求强制校验国家代码
  const isLocalHost = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
  if (isLocalHost && !country) {
    return context.next();
  }

  if (!ALLOWED_COUNTRIES.has(country)) {
    if (url.pathname.startsWith('/api/')) {
      return new Response(
        JSON.stringify({
          code: 'FORBIDDEN_REGION',
          message: '当前地区暂不支持访问，本站仅限阿联酋（迪拜）及亚美尼亚地区 IP 访问',
          data: null,
        }),
        {
          status: 403,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        },
      );
    }

    return new Response(FORBIDDEN_HTML, {
      status: 403,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  return context.next();
};
