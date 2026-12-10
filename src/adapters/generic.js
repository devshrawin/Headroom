// Counting adapter for sites that expose no usage numbers, and for sites the user adds.
// Must load after the named adapters: adapterFor() falls back to it.
(() => {
  const AM = globalThis.Headroom;

  const SEND_HINT = /(conversation|completions?|chat|ask|generate|messages?|responses?|prompt|query|stream)s?(\/|$)/i;
  const NOT_SEND = /(title|feedback|rename|delete|share|upload|history|list|search|settings|suggest|autocomplete|typeahead|vote|rating|stop|cancel|report|read|seen|sync)/i;
  const WS_TEXT = /"(content|text|prompt|message|query|input)"\s*:\s*"[^"]{2,}/;

  // Best-effort guess for unknown sites: a POST to a chat-looking path with a real body,
  // or a WebSocket frame carrying text content.
  AM.looksLikeSend = (d) => {
    const path = d.url.split('?')[0];
    if (d.method === 'WS') return WS_TEXT.test(d.body || '');
    return d.method === 'POST' && SEND_HINT.test(path) && !NOT_SEND.test(path) && (d.body || '').length > 30;
  };

  // A send seen on the page itself: Enter in the message box (not Shift+Enter, not while composing text) with something typed, or a click on a Send button.
  // Used where the network call is unknown; the 1.5 s rule below stops a send that is also seen on the network from counting twice.
  const EDITOR = '[role="textbox"], [contenteditable="true"], textarea';
  const typed = (el) => !!el && ((el.value != null ? el.value : el.textContent) || '').trim().length > 0;
  function copilotDomSend(fire) {
    const onKey = (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !e.isTrusted) return;
      const ed = e.target && e.target.closest ? e.target.closest(EDITOR) : null;
      if (ed && typed(ed)) fire();
    };
    const onClick = (e) => {
      if (!e.isTrusted) return;
      const b = e.target && e.target.closest ? e.target.closest('button, [role="button"]') : null;
      if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
      if (!/^(send|submit)\b/i.test((b.getAttribute('aria-label') || b.getAttribute('title') || '').trim()) && b.type !== 'submit') return;
      const scope = b.closest('form, [class*="ChatInput"], [id*="chat-input"]') || document;
      const ed = scope.querySelector(EDITOR);
      if (ed && typed(ed)) fire();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('click', onClick, true);
  }

  const post = (re) => (d) => d.method === 'POST' && re.test(d.url);

  // Send endpoints from community reverse-engineering (see README); unverified sites fall back to the heuristic.
  const SITES = {
    deepseek: { send: post(/\/api\/v0\/chat\/completion(\?|$)/), model: (b) => (b && b.thinking_enabled ? 'thinking' : '') },
    qwen: { send: post(/\/api\/v2\/chat\/completions/), model: (b) => (b && (b.model || (b.models && b.models[0]))) || '' },
    mistral: { send: AM.looksLikeSend },
    // Copilot: the old chat socket, plus (copilot.com is now the Microsoft 365 style app, which may send another way) the person's own Enter / Send click.
    copilot: { send: (d) => d.method === 'WS' && /\/c\/api\/chat/.test(d.url) && /"event"\s*:\s*"send"/.test(d.body || ''), dom: copilotDomSend,
      // the page asks for its own metering (see AM.parseCopilotUsage); when it does, those real numbers replace the estimate
      real: (d) => (/\/m365Copilot\/UsageStatus/.test(d.url) && d.status === 200 ? AM.parseCopilotUsage(AM.safeJSON(d.body)) : null) },
    meta: { send: (d) => d.method === 'POST' && /\/api\/graphql/.test(d.url) && /SendMessage/i.test(d.body || '') },
    poe: { send: (d) => d.method === 'POST' && /gql_POST/.test(d.url) && /sendMessageMutation/i.test(d.body || '') },
  };

  AM.makeGeneric = (id, name, cfg) => ({
    id,
    name,
    init(ctx) {
      this.est = AM.estimator(ctx, id);
      this.last = 0;
      const count = (d) => {
        // One user send often fires several matching requests; count it once.
        if (Date.now() - this.last < 1500) return;
        this.last = Date.now();
        this.est.record(cfg.model ? cfg.model(AM.safeJSON(d && d.body)) : '');
        // a site that publishes real usage only on page load: ask for it again once the answer has had time to land
        if (cfg.real && ctx.replay) for (const ms of [3000, 12000, 30000]) setTimeout(() => { if (!AM.dead) ctx.replay(); }, ms);
      };
      ctx.onRequest((d) => { if (cfg.send(d)) count(d); });
      if (cfg.dom) cfg.dom(() => count(null));
      if (cfg.real) ctx.onResponse((d) => { const meters = cfg.real(d); if (meters && meters.length) ctx.report('real', meters); });
      this.est.refresh();
      AM.every(() => ctx.visible() && this.est.refresh(), 60000);
    },
    refresh() { this.est.refresh(); },
  });

  for (const [id, cfg] of Object.entries(SITES)) {
    const p = AM.PROVIDERS.find((x) => x.id === id);
    AM.register({ ...AM.makeGeneric(id, p.name, cfg), hosts: p.hosts, ...(cfg.real ? { preferReal: true } : {}) });
  }

  AM.adapterFor = (host, settings) => {
    const named = AM.adapters.find((a) => a.hosts && a.hosts.some((h) => host === h || host.endsWith('.' + h)));
    if (named) return named;
    const site = AM.customSiteFor(host, settings);
    return site ? AM.makeGeneric('site:' + site.host, site.name || site.host, { send: AM.looksLikeSend }) : null;
  };
})();
