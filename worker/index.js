// Santa's Christmas Rescue — ask-parents API (Cloudflare Worker)
//
//   POST /api/ask-parents {kids:[a,b]}   -> emails Mum & Dad, stores the request, returns {sent:true,id}
//   GET  /api/ask-parents                -> {sent:bool, confirmed:bool}   (kids' page polls this)
//   GET  /confirm?id=...                 -> landing page for the parents with Yes / No buttons
//   POST /confirm {id, answer:'yes'|'no'}-> stores the decision
//
// Bindings: ASK (KV), EMAIL (send_email). Vars: PUBLIC_URL, PARENT_EMAIL, FROM_EMAIL.

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    // ---- kids' site: send the email ---------------------------------------------
    if (url.pathname === '/api/ask-parents' && req.method === 'POST') {
      let kids = ['Clemmie', 'Teddy'];
      try { const b = await req.json(); if (Array.isArray(b.kids) && b.kids.length) kids = b.kids.map(String).slice(0, 4); } catch {}
      const id = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
      const confirmUrl = `${env.PUBLIC_URL}/confirm?id=${id}`;
      const subject = `Santa needs to know — have ${kids.join(' and ')} been good this year?`;
      let messageId;
      try {
        const r = await env.EMAIL.send({
          to: env.PARENT_EMAIL,
          from: env.FROM_EMAIL,
          subject,
          html: parentEmailHtml(kids, confirmUrl),
          text: parentEmailText(kids, confirmUrl),
        });
        messageId = r.messageId;
      } catch (e) {
        return json({ sent: false, error: String(e?.message || e) }, 502, cors);
      }
      const rec = { id, kids, created: Date.now(), confirmed: null };
      await env.ASK.put(`req:${id}`, JSON.stringify(rec), { expirationTtl: 60 * 60 * 24 * 14 });
      await env.ASK.put('latest', JSON.stringify(rec));
      return json({ sent: true, id, messageId }, 200, cors);
    }

    // ---- kids' site: has Mum/Dad answered yet? ---------------------------------
    if (url.pathname === '/api/ask-parents' && req.method === 'GET') {
      const latest = await env.ASK.get('latest', 'json');
      if (!latest) return json({ sent: false, confirmed: false }, 200, cors);
      return json({ sent: true, confirmed: latest.confirmed === true, kids: latest.kids }, 200, cors);
    }

    // ---- parents: landing page ---------------------------------------------------
    if (url.pathname === '/confirm' && req.method === 'GET') {
      const id = (url.searchParams.get('id') || '').replace(/[^a-f0-9]/g, '').slice(0, 10);
      const rec = await env.ASK.get(`req:${id}`, 'json');
      const kids = rec?.kids || ['Clemmie', 'Teddy'];
      return new Response(confirmPage(id, kids, !!rec), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }

    if (url.pathname === '/confirm' && req.method === 'POST') {
      const { id = '', answer = '' } = await req.json().catch(() => ({}));
      const clean = String(id).replace(/[^a-f0-9]/g, '').slice(0, 10);
      const rec = await env.ASK.get(`req:${clean}`, 'json');
      if (!rec) return json({ ok: false, error: 'unknown id' }, 404, cors);
      rec.confirmed = answer === 'yes';
      rec.answered = Date.now();
      await env.ASK.put(`req:${clean}`, JSON.stringify(rec), { expirationTtl: 60 * 60 * 24 * 14 });
      const latest = await env.ASK.get('latest', 'json');
      if (latest?.id === clean) await env.ASK.put('latest', JSON.stringify(rec));
      return json({ ok: true, confirmed: rec.confirmed }, 200, cors);
    }

    return new Response('Not found', { status: 404, headers: cors });
  },
};

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...extra } });
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function parentEmailHtml(kids, confirmUrl) {
  const yes = `${confirmUrl}&answer=yes`;
  const no = `${confirmUrl}&answer=no`;
  return `<!doctype html><html><body style="margin:0;background:#0b1d3a;font-family:Helvetica,Arial,sans-serif;color:#fbf3e4">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
  <table width="520" cellpadding="0" cellspacing="0" style="background:#132a52;border-radius:16px;padding:28px 24px;max-width:100%">
    <tr><td align="center" style="font-size:26px;font-weight:800;color:#ffd166;padding-bottom:8px">A message from the North Pole</td></tr>
    <tr><td style="font-size:16px;line-height:1.55;padding:12px 0">
      Dear Mum and Dad,<br><br>
      ${esc(kids.join(' and '))} have just finished a very important job. They helped Tinsel the Elf
      find Father Christmas and saved Christmas!<br><br>
      Before Santa calls them, he needs one last thing: he wants to know whether they have been good this year.
      Only you can tell him.<br><br>
      Tap a button below. The children are waiting by the phone.
    </td></tr>
    <tr><td align="center" style="padding:18px 0 8px">
      <a href="${yes}" style="display:inline-block;background:#2a9d3f;color:#ffffff;text-decoration:none;font-weight:800;font-size:18px;padding:14px 34px;border-radius:999px">Yes, they have been good</a>
    </td></tr>
    <tr><td align="center" style="padding:8px 0 18px">
      <a href="${no}" style="display:inline-block;background:#e63946;color:#ffffff;text-decoration:none;font-weight:800;font-size:18px;padding:14px 34px;border-radius:999px">No, little monkeys</a>
    </td></tr>
    <tr><td align="center" style="font-size:12px;color:#9fb0cf;padding-top:12px">Sent by Santa's helper on behalf of ${esc(kids.join(' & '))}. No reply needed, just tap a button.</td></tr>
  </table></td></tr></table></body></html>`;
}

function parentEmailText(kids, confirmUrl) {
  return [
    'A message from the North Pole', '',
    `Dear Mum and Dad,`, '',
    `${kids.join(' and ')} have just finished a very important job. They helped Tinsel the Elf find Father Christmas and saved Christmas!`,
    'Before Santa calls them, he needs one last thing: he wants to know whether they have been good this year.',
    'Only you can tell him. Tap a link below. The children are waiting by the phone.', '',
    `Yes, they have been good: ${confirmUrl}&answer=yes`,
    `No, little monkeys: ${confirmUrl}&answer=no`,
  ].join('\n');
}

function confirmPage(id, kids, known) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Santa's list</title>
  <style>
    body{margin:0;background:#0b1d3a;color:#fbf3e4;font-family:Helvetica,Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;box-sizing:border-box}
    .c{background:#132a52;border-radius:16px;padding:28px 24px;max-width:420px;width:100%;text-align:center}
    h1{color:#ffd166;font-size:24px;margin:0 0 12px}p{line-height:1.5;font-size:16px;margin:0 0 8px}
    .b{display:block;width:100%;box-sizing:border-box;margin:10px 0;padding:16px;border-radius:999px;font-weight:800;font-size:18px;border:0;cursor:pointer}
    .y{background:#2a9d3f;color:#fff}.n{background:#e63946;color:#fff}
    #done{font-size:19px;color:#ffd166;font-weight:800;padding:16px 0 4px;display:none}
    .warn{font-size:13px;color:#9fb0cf}
  </style></head><body>
  <div class="c">
    <h1>Santa's list</h1>
    ${known ? `<p>Have <b>${esc(kids.join('</b> and <b>'))}</b> been good this year? Santa is waiting for your answer.</p>` : '<p>This link has expired or is not valid. Ask the children to press the button again.</p>'}
    <button class="b y" onclick="ans(true)">Yes, they have been good</button>
    <button class="b n" onclick="ans(false)">No, little monkeys</button>
    <div id="done"></div>
    <p class="warn">The phone will ring for them once you answer.</p>
  </div>
  <script>
    const id=${JSON.stringify(id)};
    async function ans(y){
      document.querySelectorAll('.b').forEach(b=>b.disabled=true);
      const r=await fetch('/confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,answer:y?'yes':'no'})});
      const j=await r.json();const d=document.getElementById('done');d.style.display='block';
      document.querySelectorAll('.b').forEach(b=>b.style.display='none');
      d.textContent=j.ok?(y?'Thank you! Santa will call them now.':'Noted. Santa will still call, and he will have a word with them.'):'Hmm, that link has expired. Ask the children to press the button again.';
    }
  </script></body></html>`;
}
