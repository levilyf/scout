const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey", "access-control-allow-methods": "GET, POST, PUT, OPTIONS" }
});
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const bad = (message, status = 400) => json({ error: message }, status);

async function authenticate(request, env) {
  const header = request.headers.get("authorization") || "";
  if (!header.startsWith("Bearer ")) return null;
  const response = await fetch(env.SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: header }
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user && typeof user.id === "string" ? user : null;
}
async function readJson(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 16_384) throw new Error("Request body too large");
  return request.json();
}
async function isBlocked(db, a, b) {
  const row = await db.prepare("SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1").bind(a,b,b,a).first();
  return Boolean(row);
}
async function handler(request, env) {
  if (request.method === "OPTIONS") return json({ ok: true });
  const url = new URL(request.url);
  if (url.pathname === "/health") return json({ ok: true, service: "scout-api", version: 1 });
  const user = await authenticate(request, env);
  if (!user) return bad("Authentication required", 401);
  const db = env.DB;
  const userId = user.id;

  if (url.pathname === "/v1/me" && request.method === "GET") {
    const profile = await db.prepare("SELECT user_id, username, display_name, avatar_url, created_at, updated_at FROM profiles WHERE user_id=?").bind(userId).first();
    return json({ user: { id: userId, email: user.email }, profile: profile || null });
  }

  if (url.pathname === "/v1/profile" && request.method === "PUT") {
    let body; try { body = await readJson(request); } catch { return bad("Invalid request body"); }
    const username = String(body.username || "").trim().toLowerCase();
    const displayName = String(body.displayName || "").trim();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return bad("Username must be 3-20 characters using letters, numbers or underscores");
    if (displayName.length < 1 || displayName.length > 60) return bad("Display name must be 1-60 characters");
    const timestamp = now();
    try {
      await db.prepare(`INSERT INTO profiles (user_id,username,display_name,created_at,updated_at)
        VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,display_name=excluded.display_name,updated_at=excluded.updated_at`)
        .bind(userId,username,displayName,timestamp,timestamp).run();
    } catch { return bad("Username is unavailable", 409); }
    return json({ ok: true });
  }

  if (url.pathname === "/v1/settings/sharing" && request.method === "GET") {
    const row = await db.prepare("SELECT auto_share_confirmed_purchases FROM user_settings WHERE user_id=?").bind(userId).first();
    return json({ autoShareConfirmedPurchases: row?.auto_share_confirmed_purchases === 1 });
  }
  if (url.pathname === "/v1/settings/sharing" && request.method === "PUT") {
    let body; try { body = await readJson(request); } catch { return bad("Invalid request body"); }
    if (typeof body.enabled !== "boolean") return bad("enabled must be boolean");
    await db.prepare(`INSERT INTO user_settings (user_id,auto_share_confirmed_purchases,updated_at)
      VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET auto_share_confirmed_purchases=excluded.auto_share_confirmed_purchases,updated_at=excluded.updated_at`)
      .bind(userId, body.enabled ? 1 : 0, now()).run();
    return json({ ok: true, autoShareConfirmedPurchases: body.enabled });
  }

  if (url.pathname === "/v1/accounts" && request.method === "POST") {
    let b; try { b = await readJson(request); } catch { return bad("Invalid request body"); }
    const name = String(b.name || "").trim(), currency = String(b.currency || "").toUpperCase();
    const amount = Number(b.openingBalanceMinor ?? 0), accountId = String(b.id || id());
    if (!name || name.length > 60 || !/^[A-Z]{3}$/.test(currency) || !Number.isSafeInteger(amount) || amount < 0) return bad("Invalid account fields");
    const timestamp = now();
    await db.prepare("INSERT INTO accounts (id,user_id,name,type,currency,opening_balance_minor,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)")
      .bind(accountId,userId,name,b.type || "manual",currency,amount,timestamp,timestamp).run();
    return json({ id: accountId }, 201);
  }

  if (url.pathname === "/v1/transactions" && request.method === "POST") {
    let b; try { b = await readJson(request); } catch { return bad("Invalid request body"); }
    const accountId = String(b.accountId || ""), transactionId = String(b.id || id());
    const amount = Number(b.amountMinor), currency = String(b.currency || "").toUpperCase();
    const type = String(b.type || ""), status = String(b.status || ""), source = String(b.source || "manual");
    if (!accountId || !Number.isSafeInteger(amount) || amount <= 0 || !/^[A-Z]{3}$/.test(currency) ||
        !["expense","income","transfer"].includes(type) || !["pending","confirmed","ignored"].includes(status) ||
        !["manual","sms","notification","import"].includes(source)) return bad("Invalid transaction fields");
    const account = await db.prepare("SELECT id,currency FROM accounts WHERE id=? AND user_id=?").bind(accountId,userId).first();
    if (!account || account.currency !== currency) return bad("Account not found or currency mismatch", 404);
    const timestamp = now(), occurredAt = String(b.occurredAt || timestamp);
    await db.prepare(`INSERT INTO transactions (id,user_id,account_id,type,status,amount_minor,currency,category,merchant,description,source,occurred_at,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`)
      .bind(transactionId,userId,accountId,type,status,amount,currency,b.category ? String(b.category).slice(0,60) : null,
        b.merchant ? String(b.merchant).slice(0,120) : null,b.description ? String(b.description).slice(0,160) : null,
        source,occurredAt,timestamp,timestamp).run();

    if (status === "confirmed" && type === "expense" && source !== "manual" && b.shareEligible !== false) {
      const pref = await db.prepare("SELECT auto_share_confirmed_purchases FROM user_settings WHERE user_id=?").bind(userId).first();
      const merchant = String(b.merchant || "").trim().slice(0,120);
      if (pref?.auto_share_confirmed_purchases === 1 && merchant) {
        await db.prepare(`INSERT INTO purchase_posts (id,owner_id,transaction_id,merchant,amount_minor,currency,category,purchased_at,created_at)
          VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(transaction_id) DO NOTHING`)
          .bind(id(),userId,transactionId,merchant,amount,currency,b.category ? String(b.category).slice(0,60) : null,occurredAt,timestamp).run();
      }
    }
    return json({ ok: true, id: transactionId }, 201);
  }

  if (url.pathname === "/v1/feed" && request.method === "GET") {
    const rows = await db.prepare(`SELECT p.id,p.owner_id,p.merchant,p.amount_minor,p.currency,p.category,p.purchased_at,p.created_at,
      pr.username,pr.display_name FROM purchase_posts p
      JOIN friendships f ON (f.user_low_id=? AND f.user_high_id=p.owner_id) OR (f.user_high_id=? AND f.user_low_id=p.owner_id)
      JOIN profiles pr ON pr.user_id=p.owner_id
      WHERE p.owner_id<>? AND NOT EXISTS (
        SELECT 1 FROM blocks b WHERE (b.blocker_id=? AND b.blocked_id=p.owner_id) OR (b.blocker_id=p.owner_id AND b.blocked_id=?)
      )
      ORDER BY p.created_at DESC LIMIT 50`).bind(userId,userId,userId,userId,userId).all();
    return json({ posts: rows.results || [] });
  }

  if (url.pathname === "/v1/friends/requests" && request.method === "POST") {
    let b; try { b = await readJson(request); } catch { return bad("Invalid request body"); }
    const username = String(b.username || "").trim().toLowerCase();
    const target = await db.prepare("SELECT user_id FROM profiles WHERE username=?").bind(username).first();
    if (!target) return bad("User not found", 404);
    if (target.user_id === userId) return bad("You cannot add yourself");
    if (await isBlocked(db,userId,target.user_id)) return bad("This user is unavailable", 404);
    const low = userId < target.user_id ? userId : target.user_id, high = userId < target.user_id ? target.user_id : userId;
    const friendship = await db.prepare("SELECT 1 FROM friendships WHERE user_low_id=? AND user_high_id=?").bind(low,high).first();
    if (friendship) return bad("Already friends", 409);
    const pending = await db.prepare("SELECT id FROM friend_requests WHERE requester_id=? AND recipient_id=? AND status='pending'").bind(target.user_id,userId).first();
    if (pending) {
      await db.batch([
        db.prepare("UPDATE friend_requests SET status='accepted',updated_at=? WHERE id=?").bind(now(),pending.id),
        db.prepare("INSERT OR IGNORE INTO friendships (user_low_id,user_high_id,created_at) VALUES (?,?,?)").bind(low,high,now())
      ]);
      return json({ ok:true, status:"accepted" });
    }
    await db.prepare("INSERT INTO friend_requests (id,requester_id,recipient_id,status,created_at,updated_at) VALUES (?,?,?,'pending',?,?) ON CONFLICT(requester_id,recipient_id) DO UPDATE SET status='pending',updated_at=excluded.updated_at")
      .bind(id(),userId,target.user_id,now(),now()).run();
    return json({ ok:true, status:"pending" },201);
  }

  if (url.pathname === "/v1/friends/requests/accept" && request.method === "POST") {
    let b; try { b = await readJson(request); } catch { return bad("Invalid request body"); }
    const requestId = String(b.requestId || "");
    const req = await db.prepare("SELECT id,requester_id,recipient_id FROM friend_requests WHERE id=? AND recipient_id=? AND status='pending'").bind(requestId,userId).first();
    if (!req) return bad("Request not found",404);
    if (await isBlocked(db,userId,req.requester_id)) return bad("Request unavailable",404);
    const low = userId < req.requester_id ? userId : req.requester_id, high = userId < req.requester_id ? req.requester_id : userId;
    await db.batch([
      db.prepare("UPDATE friend_requests SET status='accepted',updated_at=? WHERE id=?").bind(now(),requestId),
      db.prepare("INSERT OR IGNORE INTO friendships (user_low_id,user_high_id,created_at) VALUES (?,?,?)").bind(low,high,now())
    ]);
    return json({ ok:true });
  }

  if (url.pathname === "/v1/blocks" && request.method === "POST") {
    let b; try { b = await readJson(request); } catch { return bad("Invalid request body"); }
    const blockedId = String(b.userId || "");
    if (!blockedId || blockedId === userId) return bad("Invalid user");
    const low = userId < blockedId ? userId : blockedId, high = userId < blockedId ? blockedId : userId;
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO blocks (blocker_id,blocked_id,created_at) VALUES (?,?,?)").bind(userId,blockedId,now()),
      db.prepare("DELETE FROM friendships WHERE user_low_id=? AND user_high_id=?").bind(low,high),
      db.prepare("UPDATE friend_requests SET status='cancelled',updated_at=? WHERE (requester_id=? AND recipient_id=?) OR (requester_id=? AND recipient_id=?)").bind(now(),userId,blockedId,blockedId,userId)
    ]);
    return json({ ok:true });
  }

  return bad("Not found",404);
}
export default {
  async fetch(request, env) {
    try { return await handler(request,env); }
    catch (error) {
      // Never log request bodies, auth headers, tokens, or financial payloads.
      return json({ error: "Internal server error" },500);
    }
  }
};
