// server/gotoClient.js
import fetch from "node-fetch";

function nowSec() { return Math.floor(Date.now() / 1000); }

export class GoToAuth {
  constructor(cfg) {
    this.mode = cfg.AUTH_MODE || "AUTH_CODE";
    this.authorizeUrl = cfg.GOTO_OAUTH_AUTHORIZE_URL || "https://authentication.logmeininc.com/oauth/authorize";
    this.tokenUrl = cfg.GOTO_OAUTH_TOKEN_URL || "https://authentication.logmeininc.com/oauth/token";
    this.clientId = cfg.GOTO_CLIENT_ID;
    this.clientSecret = cfg.GOTO_CLIENT_SECRET;
    this.redirectUri = cfg.GOTO_REDIRECT_URI;
    this.scopes = cfg.GOTO_SCOPES || "calls.v2.initiate messaging.v1.send";
    this.staticToken = cfg.GOTO_BEARER_TOKEN || null;
    this.token = {
      access_token: null,
      refresh_token: null,
      expires_at: 0
    };
  }

  buildAuthorizeUrl(state = "") {
    const url = new URL(this.authorizeUrl);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", this.clientId);
    url.searchParams.set("redirect_uri", this.redirectUri);
    url.searchParams.set("scope", this.scopes);
    if (state) url.searchParams.set("state", state);
    return url.toString();
  }

  async exchangeCodeForToken(code) {
    const body = new URLSearchParams();
    body.set("grant_type", "authorization_code");
    body.set("code", code);
    body.set("redirect_uri", this.redirectUri);
    const auth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64");
    const resp = await fetch(this.tokenUrl, {
      method: "POST",
      headers: {
        "Authorization": `Basic ${auth}`,
        "Accept": "application/json",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => "");
      throw new Error(`Falha ao trocar code por token (${resp.status}): ${txt}`);
    }
    const data = await resp.json();
    this._setToken(data);
    return data;
  }

  async refreshToken(refreshTokenPassado) {
    // 1. Ele prioriza a chave que o server.js mandou (lida do cofre JSON).
    const tokenParaUsar = refreshTokenPassado || (this.token && this.token.refresh_token);

    if (!tokenParaUsar) throw new Error("Sem refresh_token para renovar.");

    const body = new URLSearchParams();
    body.set("grant_type", "refresh_token");
    body.set("refresh_token", tokenParaUsar);

    const auth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64");

    const resp = await fetch(this.tokenUrl, {
      method: "POST",
      headers: {
        "Authorization": `Basic ${auth}`,
        "Accept": "application/json",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body
    });

    // 2. A SUA lógica de erro que é excelente e mantivemos:
    if (!resp.ok) {
      const txt = await resp.text().catch(() => "");
      throw new Error(`Falha ao renovar token (${resp.status}): ${txt}`);
    }

    const data = await resp.json();

    // 3. Atualiza a memória interna e devolve para o server.js salvar
    this._setToken(data);
    return data;
  }

  async getToken() {
    if (this.mode === "BEARER") {
      if (!this.staticToken) throw new Error("GOTO_BEARER_TOKEN não definido");
      return this.staticToken;
    }
    if (this.token.access_token && this.token.expires_at > nowSec() + 15) {
      return this.token.access_token;
    }
    if (this.token.refresh_token) {
      await this.refreshToken();
      return this.token.access_token;
    }
    throw new Error("Não autenticado. Acesse /oauth/login para conectar sua conta GoTo.");
  }

  getTokenStatus() {
    return {
      hasAccessToken: Boolean(this.token.access_token),
      hasRefreshToken: Boolean(this.token.refresh_token),
      expires_at: this.token.expires_at || 0,
      expires_in: Math.max(0, (this.token.expires_at || 0) - nowSec())
    };
  }
  clearToken() {
    this.token = { access_token: null, refresh_token: null, expires_at: 0 };
  }
  _setToken(data) {
    const { access_token, refresh_token, expires_in } = data || {};
    this.token.access_token = access_token || null;
    if (refresh_token) this.token.refresh_token = refresh_token;
    this.token.expires_at = nowSec() + Math.max(0, (expires_in || 300) - 20);
  }
}

export class GoToCalls {
  constructor(cfg, auth) {
    this.baseUrl = (cfg.GOTO_CALLS_BASE_URL || "https://api.goto.com/calls/v2").replace(/\/$/, "");
    this.auth = auth;
  }
  async initiateCall(payload, overrideToken = null) {
    const token = overrideToken || await this.auth.getToken();
    const resp = await fetch(`${this.baseUrl}/calls`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    const text = await resp.text().catch(() => "");
    let data;
    try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }

    return { status: resp.status, ok: resp.ok, data };
  }

  async listLines() {
    const token = await this.auth.getToken();
    const resp = await fetch(`${this.baseUrl}/lines`, {
      headers: { "Authorization": `Bearer ${token}` }
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
  }
}

// Transformei sendMessage em uma função exportada corretamente
export async function sendMessage(token, { ownerPhoneNumber, contactPhoneNumber, message }) {
  const url = "https://api.goto.com/messaging/v1/messages";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
      "Accept": "application/json"
    },
    body: JSON.stringify({
      ownerPhoneNumber: ownerPhoneNumber,
      contactPhoneNumbers: [contactPhoneNumber],
      body: message
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || data.errorCode || "Erro ao enviar mensagem");
  }
  return data;
}