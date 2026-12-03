// Claude: reads the same usage endpoint that powers Settings > Usage (real numbers),
// plus per-chat length / cache / next-message estimates from the open conversation.
(() => {
  const AM = globalThis.Headroom;
  const LABELS = {
    five_hour: 'Session (5h)',
    seven_day: 'Weekly',
    seven_day_opus: 'Weekly · Opus',
    seven_day_sonnet: 'Weekly · Sonnet',
    seven_day_oauth_apps: 'Weekly · Apps',
  };
  const USAGE_RE = /\/api\/organizations\/([^/]+)\/usage(\?|$)/;

  AM.register({
    id: 'claude',
    name: 'Claude',
    hosts: ['claude.ai'],

    init(ctx) {
      this.ctx = ctx;
      this.org = null;
      ctx.onResponse((d) => {
        const m = d.url.match(USAGE_RE);
        if (m && d.status === 200) {
          this.org = m[1];
          this.parse(AM.safeJSON(d.body));
        }
      });
      ctx.onRequest((d) => {
        if (d.method === 'POST' && /\/completion(\?|$)/.test(d.url)) {
          if (AM.stats) { const j = AM.safeJSON(d.body); AM.stats.record('claude', j && typeof j.model === 'string' ? j.model : ''); } // one more message, for Settings > Stats
          clearTimeout(this.t1);
          clearTimeout(this.t2);
          this.t1 = setTimeout(() => { this.refreshChat(); this.refresh(); }, 5000);
          this.t2 = setTimeout(() => { this.refreshChat(); this.refresh(); }, 45000);
        }
      });
      this.refreshChat();
      this.refresh();
      AM.every(() => ctx.visible() && this.refresh(), 60000);
      document.addEventListener('visibilitychange', () => {
        if (!ctx.visible()) return;
        this.refresh();
        if (Date.now() - (this.chatAt || 0) > 5 * 60e3) this.refreshChat(); // the chat may have moved on in another tab
      });
      // claude.ai is a single-page app: watch for switching chats.
      this.path = location.pathname;
      AM.every(() => {
        if (location.pathname !== this.path) {
          this.path = location.pathname;
          this.refreshChat();
        }
      }, 1000);
    },

    chatId() {
      return (location.pathname.match(/\/chat\/([0-9a-f-]{36})/i) || [])[1] || null;
    },

    // The whole conversation is fetched only when the open chat changes, after a send, or when the tab comes back after a
    // while. It used to be fetched on every 60 s usage poll, which for a long chat is megabytes a minute per tab.
    async refreshChat() {
      const id = this.chatId();
      if (!id) return this.ctx.setChat(null);
      this.chatAt = Date.now();
      try {
        const org = await this.orgId();
        const conv = await this.ctx.getJSON(
          `/api/organizations/${org}/chat_conversations/${id}?tree=True&rendering_mode=messages&render_all_tools=true`);
        if (id === this.chatId()) this.ctx.setChat(AM.claudeChatStats(conv));
      } catch (e) {
        this.ctx.log('chat fetch failed:', e.message);
      }
    },

    // One-off, asked for from Settings > Stats for nerds: the send times of your messages in your most recent chats, read through this
    // logged-in tab like the usage and chat fetches above. Only a time and the model are kept (by the caller); no text leaves this function.
    async history(max = 100) {
      const org = await this.orgId();
      const progress = (done, total) => { try { chrome.storage.local.set({ 'claude.import': { done, total, t: Date.now() } }); } catch {} };
      const list = []; const seen = new Set();
      for (let offset = 0; list.length < max && offset < 400; offset += 100) {
        const page = await this.ctx.getJSON(`/api/organizations/${org}/chat_conversations?limit=100&offset=${offset}`);
        const arr = Array.isArray(page) ? page : Array.isArray(page && page.data) ? page.data : [];
        let fresh = 0;
        for (const c of arr) if (c && c.uuid && !seen.has(c.uuid)) { seen.add(c.uuid); list.push(c); fresh++; }
        if (arr.length < 100 || !fresh) break;
      }
      list.sort((a, b) => (Date.parse(b.updated_at || '') || 0) - (Date.parse(a.updated_at || '') || 0));
      const chats = list.slice(0, max), events = [];
      const started = Date.now();
      progress(0, chats.length);
      for (let i = 0; i < chats.length; i++) {
        if (Date.now() - started > 4 * 60e3) break;
        try {
          const conv = await this.ctx.getJSON(`/api/organizations/${org}/chat_conversations/${chats[i].uuid}?tree=True&rendering_mode=messages`);
          for (const m of (conv && conv.chat_messages) || []) {
            const mine = m && (m.sender === 'human' || m.role === 'user');
            const t = Date.parse((m && m.created_at) || '');
            if (mine && isFinite(t)) events.push({ t, m: conv.model || chats[i].model || '' });
          }
        } catch (e) { this.ctx.log('history: a chat could not be read:', e.message); }
        progress(i + 1, chats.length);
        await new Promise((r) => setTimeout(r, 120)); // gently
      }
      return { events, chats: chats.length };
    },

    async orgId() {
      if (this.org) return this.org;
      const c = document.cookie.match(/(?:^|;\s*)lastActiveOrg=([^;]+)/);
      if (c) return (this.org = decodeURIComponent(c[1]));
      // the usage and the chat refresh both ask at start-up: share one lookup instead of making two
      if (!this.orgLookup) {
        this.orgLookup = this.ctx.getJSON('/api/organizations').then((orgs) => {
          const list = Array.isArray(orgs) ? orgs : [];
          const pick = list.find((o) => (o.capabilities || []).includes('chat')) || list[0];
          if (!pick) throw new Error('no organization');
          return (this.org = pick.uuid || pick.id);
        }).finally(() => { this.orgLookup = null; });
      }
      return this.orgLookup;
    },

    async refresh() {
      try {
        const org = await this.orgId();
        this.parse(await this.ctx.getJSON(`/api/organizations/${org}/usage`));
      } catch (e) {
        this.ctx.log('usage fetch failed:', e.message);
        if (/^40[134]/.test(e.message)) this.org = null;
        this.ctx.problem(AM.errIsAuth(e) ? 'signin' : 'error', AM.errIsAuth(e) ? '' : 'Usage request failed: ' + AM.errText(e));
      }
    },

    parse(j) {
      if (!j || typeof j !== 'object') return;
      const meters = [];
      for (const [k, v] of Object.entries(j)) {
        if (!v || typeof v !== 'object' || typeof v.utilization !== 'number') continue;
        // Unused buckets come back as 0% with no reset time; hide until they start counting.
        if (v.utilization === 0 && !v.resets_at && !LABELS[k]) continue;
        meters.push({
          id: k,
          label: LABELS[k] || AM.prettyKey(k),
          pct: v.utilization,
          resetAt: AM.toTime(v.resets_at),
          source: 'real',
          // Model-specific and codenamed buckets are shown in the panel but never drive the bar.
          secondary: k !== 'five_hour' && k !== 'seven_day',
        });
      }
      if (meters.length) this.ctx.report('real', meters);
      else { this.ctx.log('usage response had no utilization fields', j); this.ctx.problem('error', 'The usage response had no usage figures'); }
    },
  });
})();
