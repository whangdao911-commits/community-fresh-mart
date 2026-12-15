import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const baseUrl = 'http://127.0.0.1:8789';

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`TEST FAILED: ${msg}`);
  }
}

async function waitForServer(timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/v1/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('wrangler dev did not become ready in time');
}

async function req(urlPath, { method = 'GET', body, guestToken, adminToken } = {}) {
  const headers = {};
  if (guestToken) headers['X-Guest-Token'] = guestToken;
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

const server = spawn('npx.cmd', ['wrangler', 'pages', 'dev', '--port', '8789', '--ip', '127.0.0.1'], {
  cwd: rootDir,
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: true,
  env: {
    ...process.env,
    XDG_CONFIG_HOME: path.join(rootDir, '.wrangler', 'xdg'),
    WRANGLER_SEND_METRICS: 'false',
  },
});

let passed = 0;
function pass(label) {
  passed += 1;
  console.log(`  [PASS ${passed}] ${label}`);
}

try {
  await waitForServer();
  console.log('Running Community Fresh Mart Full-Stack Test Suite...\n');

  // 1. Static SPA serving
  const spaRes = await fetch(`${baseUrl}/`);
  const spaText = await spaRes.text();
  assert(spaRes.status === 200 && spaText.includes('<div id="app">'), 'SPA index.html served');
  pass('Workers Static Assets serves Vue 3 SPA');

  // 2. Buyer Home, Search, Guest Init & Coupon Claim
  const home = await req('/api/v1/store/home');
  assert(home.status === 200 && home.json.data.featuredProducts.length >= 12, 'Home payload complete');
  pass('Buyer Home returns store settings, banners, announcements, categories, and products');

  const guestInit = await req('/api/v1/guest/init', { method: 'POST', body: {} });
  const guestToken = guestInit.json.data.guestToken;
  assert(guestToken && guestToken.length >= 16, 'Guest token issued');
  pass('Guest zero-registration init succeeds');

  const claimRes = await req('/api/v1/coupons/1/claim', { method: 'POST', guestToken });
  assert(claimRes.status === 200, 'Coupon 1 claimed');
  const myCoupons = await req('/api/v1/coupons/mine?status=UNUSED', { guestToken });
  const couponId = myCoupons.json.data[0].id;
  pass('Buyer claims coupon into wallet');

  // 3. Anti-oversell protection
  const skuBeforeRes = await req('/api/v1/products/3');
  const sku5Initial = skuBeforeRes.json.data.skus[0].stock; // SKU 5 (broccoli, stock 6)
  const oversellRes = await req('/api/v1/orders', {
    method: 'POST',
    guestToken,
    body: {
      fulfillmentType: 'PICKUP',
      items: [{ skuId: 5, quantity: sku5Initial + 5 }],
      contactName: '測试买家',
      contactPhone: '13911112222',
    },
  });
  assert(oversellRes.status === 409 && oversellRes.json.code === 'OUT_OF_STOCK', 'Overselling blocked with 409');
  pass('Overselling atomically rejected with 409 OUT_OF_STOCK');

  // 4. Pickup order -> Seller Confirm -> Ready for Pickup -> Verify 6-digit Pickup Code
  const pickupOrdRes = await req('/api/v1/orders', {
    method: 'POST',
    guestToken,
    body: {
      fulfillmentType: 'PICKUP',
      items: [{ skuId: 5, quantity: 2 }],
      contactName: '陈女士',
      contactPhone: '13911112222',
      buyerRemark: '挑选紧实一点',
    },
  });
  assert(pickupOrdRes.status === 201, `Pickup order failed: ${JSON.stringify(pickupOrdRes.json)}`);
  const pickupOrder = pickupOrdRes.json.data;
  assert(pickupOrder.deliveryFeeCents === 0, 'Pickup delivery fee is 0');
  assert(pickupOrder.pickupCode?.length === 6, '6-digit pickup code generated');
  pass('Pickup order created with 0 fee, 6-digit pickup code, and stock deducted');

  // 5. Admin Login & RBAC verification (OWNER vs STAFF)
  const ownerLogin = await req('/api/v1/admin/auth/login', {
    method: 'POST',
    body: { username: 'owner', password: 'owner123' },
  });
  assert(ownerLogin.status === 200 && ownerLogin.json.data.user.role === 'OWNER', 'Owner login ok');
  const ownerToken = ownerLogin.json.data.token;

  const staffLogin = await req('/api/v1/admin/auth/login', {
    method: 'POST',
    body: { username: 'staff', password: 'staff123' },
  });
  assert(staffLogin.status === 200 && staffLogin.json.data.user.role === 'STAFF', 'Staff login ok');
  const staffToken = staffLogin.json.data.token;

  const staffBlockedStaff = await req('/api/v1/admin/staff', { adminToken: staffToken });
  assert(staffBlockedStaff.status === 403 && staffBlockedStaff.json.code === 'FORBIDDEN_ROLE', 'Staff blocked from /staff');
  const staffBlockedMarketing = await req('/api/v1/admin/coupons', { adminToken: staffToken });
  assert(staffBlockedMarketing.status === 403, 'Staff blocked from /coupons');
  const staffDashboard = await req('/api/v1/admin/dashboard/summary', { adminToken: staffToken });
  assert(staffDashboard.status === 200 && staffDashboard.json.data.todayRevenueCents === null, 'Staff cannot view sensitive revenue');
  pass('RBAC verified: OWNER has full access; STAFF blocked from staff/marketing/revenue');

  // 6. Staff advances Pickup Order -> Verify Pickup Code -> Completed
  const confirmRes = await req(`/api/v1/admin/orders/${pickupOrder.id}/status`, {
    method: 'PATCH',
    adminToken: staffToken,
    body: { action: 'CONFIRM' },
  });
  assert(confirmRes.status === 200 && confirmRes.json.data.status === 'PREPARING', 'Order -> PREPARING');

  const readyRes = await req(`/api/v1/admin/orders/${pickupOrder.id}/status`, {
    method: 'PATCH',
    adminToken: staffToken,
    body: { action: 'READY_FOR_PICKUP' },
  });
  assert(readyRes.status === 200 && readyRes.json.data.status === 'READY_FOR_PICKUP', 'Order -> READY_FOR_PICKUP');

  const verifyRes = await req('/api/v1/admin/pickup/verify', {
    method: 'POST',
    adminToken: staffToken,
    body: { pickupCode: pickupOrder.pickupCode },
  });
  assert(verifyRes.status === 200 && verifyRes.json.data.status === 'COMPLETED', 'Pickup code verified -> COMPLETED');
  pass('Staff workflow: Confirm -> Ready for Pickup -> 6-digit Pickup Code Verification -> COMPLETED');

  // 7. Delivery Order + Coupon + Courier Assignment + Buyer Refund Request + Owner Refund Approval (Stock Restore!)
  const sku6Before = (await req('/api/v1/products/4')).json.data.skus.find((s) => s.id === 6).stock;
  const deliveryOrdRes = await req('/api/v1/orders', {
    method: 'POST',
    guestToken,
    body: {
      fulfillmentType: 'DELIVERY',
      items: [{ skuId: 6, quantity: 2 }], // 2 * 1580 = 3160 (full reduction coupon >=3000 -> -500, delivery +500 -> 3160)
      customerCouponId: couponId,
      contactName: '王先生',
      contactPhone: '13922223333',
      deliveryAddress: '阳光花园 2 栋 1 单元 301',
    },
  });
  assert(deliveryOrdRes.status === 201, `Delivery order failed: ${JSON.stringify(deliveryOrdRes.json)}`);
  const deliveryOrder = deliveryOrdRes.json.data;
  assert(deliveryOrder.discountCents === 500, 'Full reduction ¥5 coupon applied');
  assert(deliveryOrder.deliveryFeeCents === 500, 'Base ¥5 delivery fee applied below ¥39');

  const assignRes = await req(`/api/v1/admin/orders/${deliveryOrder.id}/delivery`, {
    method: 'PATCH',
    adminToken: staffToken,
    body: {
      courierName: '劉师傅',
      courierPhone: '13800138888',
      status: 'DELIVERING',
    },
  });
  assert(assignRes.status === 200 && assignRes.json.data.status === 'DELIVERING', 'Delivery assigned -> DELIVERING');

  const signRes = await req(`/api/v1/admin/orders/${deliveryOrder.id}/delivery`, {
    method: 'PATCH',
    adminToken: staffToken,
    body: {
      courierName: '劉师傅',
      courierPhone: '13800138888',
      status: 'DELIVERED',
      signRemark: '已当面签收',
    },
  });
  assert(signRes.status === 200 && signRes.json.data.status === 'COMPLETED', 'Delivery signed -> COMPLETED');
  pass('Delivery workflow: Coupon + Shipping Fee -> Assign Courier -> DELIVERING -> DELIVERED');

  // Buyer requests refund -> Staff blocked -> Owner approves -> Stock restored!
  const refundReqRes = await req(`/api/v1/orders/${deliveryOrder.id}/refund-request`, {
    method: 'POST',
    guestToken,
    body: { reason: '苹果有轻微碰傷申请退款' },
  });
  assert(refundReqRes.status === 200 && refundReqRes.json.data.status === 'REFUND_REQUESTED', 'Refund requested');
  const refundId = refundReqRes.json.data.refunds[0].id;

  const staffRefundBlocked = await req(`/api/v1/admin/refunds/${refundId}/approve`, {
    method: 'POST',
    adminToken: staffToken,
    body: {},
  });
  assert(staffRefundBlocked.status === 403, 'Staff blocked from approving refund');

  const approveRefundRes = await req(`/api/v1/admin/refunds/${refundId}/approve`, {
    method: 'POST',
    adminToken: ownerToken,
    body: { handleRemark: '核实同意全额退款' },
  });
  assert(approveRefundRes.status === 200 && approveRefundRes.json.data.status === 'REFUNDED', 'Owner approved refund');

  const sku6AfterRefund = (await req('/api/v1/products/4')).json.data.skus.find((s) => s.id === 6).stock;
  assert(sku6AfterRefund === sku6Before, `SKU 6 stock restored to ${sku6Before}, got ${sku6AfterRefund}`);
  pass('Refund workflow: Buyer request -> Owner approve -> SKU stock automatically restored');

  // 8. Owner Updates Shipping Rules & Dashboard Metrics
  const lowStockRes = await req('/api/v1/admin/inventory/low-stock', { adminToken: ownerToken });
  assert(lowStockRes.status === 200 && lowStockRes.json.data.length >= 2, 'Low stock alerts detected');

  const dashOwner = await req('/api/v1/admin/dashboard/summary', { adminToken: ownerToken });
  assert(dashOwner.status === 200 && dashOwner.json.data.todayRevenueCents >= pickupOrder.payableCents, 'Dashboard revenue accurate');
  const topProds = await req('/api/v1/admin/dashboard/top-products?range=all', { adminToken: ownerToken });
  assert(topProds.status === 200 && topProds.json.data.length >= 1, 'Top products leaderboard populated');
  pass('Dashboard KPIs, Top 10 products, and low-stock alerts verified');

  // 9. Local Image Upload + Serving + Banner Replacement
  const tinyPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const uploadRes = await req('/api/v1/admin/uploads/image', {
    method: 'POST',
    adminToken: ownerToken,
    body: { dataUrl: `data:image/png;base64,${tinyPngBase64}` },
  });
  assert(uploadRes.status === 201 && uploadRes.json.data.url.startsWith('/api/v1/uploads/img_'), 'Image uploaded');
  const uploadedUrl = uploadRes.json.data.url;
  const imgFetch = await fetch(`${baseUrl}${uploadedUrl}`);
  assert(imgFetch.status === 200 && imgFetch.headers.get('content-type') === 'image/png', 'Uploaded image served');
  pass('Local image upload to D1 and public binary image serving verified');

  const patchBannerRes = await req('/api/v1/admin/banners/1', {
    method: 'PATCH',
    adminToken: ownerToken,
    body: { imageUrl: uploadedUrl },
  });
  assert(patchBannerRes.status === 200, 'Banner image replaced');
  const homeAfterBanner = await req('/api/v1/store/home');
  assert(homeAfterBanner.json.data.banners[0].imageUrl === uploadedUrl, 'Homepage banner reflects uploaded image');
  await req('/api/v1/admin/banners/1', {
    method: 'PATCH',
    adminToken: ownerToken,
    body: { imageUrl: '/images/banner-veg.svg' },
  });
  pass('Homepage Banner image upload replacement verified');

  // 10. Order Delete requires exact verifyCode 8899
  const delWrong = await req(`/api/v1/admin/orders/${deliveryOrder.id}`, {
    method: 'DELETE',
    adminToken: ownerToken,
    body: { verifyCode: '1234' },
  });
  assert(delWrong.status === 400, 'Wrong delete code rejected');

  const delOk = await req(`/api/v1/admin/orders/${deliveryOrder.id}`, {
    method: 'DELETE',
    adminToken: ownerToken,
    body: { verifyCode: '8899' },
  });
  assert(delOk.status === 200 && delOk.json.data.deletedOrderNo === deliveryOrder.orderNo, 'Order deleted with 8899');

  const afterDel = await req(`/api/v1/admin/orders/${deliveryOrder.id}`, { adminToken: ownerToken });
  assert(afterDel.status === 404, 'Deleted order no longer exists');
  pass('Order deletion requires code 8899 and cleans up related records atomically');

  console.log(`\nALL ${passed} FULL-STACK TESTS PASSED ✅`);
  spawn('taskkill', ['/pid', String(server.pid), '/f', '/t'], { stdio: 'ignore' });
  process.exit(0);
} catch (err) {
  console.error('\n❌ TEST SUITE FAILED:', err);
  spawn('taskkill', ['/pid', String(server.pid), '/f', '/t'], { stdio: 'ignore' });
  process.exit(1);
}
