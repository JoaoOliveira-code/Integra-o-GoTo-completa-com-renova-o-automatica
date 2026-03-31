// assets/js/gotoApi.js

(function verificarLoginPelaUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  const lineIdDaUrl = urlParams.get('lineId');

  if (lineIdDaUrl) {
    console.log("🚀 ID capturado da URL com sucesso:", lineIdDaUrl);
    localStorage.setItem("default_line_id", lineIdDaUrl);
    window.history.replaceState({}, document.title, window.location.pathname);
    if (typeof onConnected === "function") onConnected();
  }
})();

window.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "GOTO_LOGIN_SUCCESS") return;
  const lineId = event.data.lineId;
  console.log("🚀 SUCESSO! Frontend recebeu o Ramal:", lineId);
  localStorage.setItem("default_line_id", lineId);
  if (typeof onConnected === "function") onConnected();
}, false);

(function () {
  const DEFAULT_TIMEOUT_MS = 15000;
  function withTimeout(promiseFactory, ms) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    return promiseFactory(ctrl.signal)
      .finally(() => clearTimeout(timer))
      .catch((e) => {
        if (e && e.name === "AbortError") {
          throw new Error("Tempo de requisição excedido");
        }
        throw e;
      });
  }

  function mapErrorMessage(data, res) {
    const code = data?.code || data?.errorCode || "";
    if (code === "AUTHZ_INSUFFICIENT_SCOPE") return "Escopo insuficiente (verifique seu OAuth).";
    if (code === "INVALID_TOKEN") return "Token inválido. Faça login novamente.";
    if (code === "EXPIRED_TOKEN") return "Token expirado. Faça login novamente.";
    if (code === "NOT_FOUND") return "Recurso não encontrado na organização.";
    if (code === "PHONE_NUMBER_OPTED_OUT") return "Este número optou por não receber mensagens (Opt-out).";
    if (code === "TOO_MANY_REQUESTS" || code === "QUOTA_REACHED") return "Limite de mensagens atingido para este mês.";
    return data?.error || data?.message || res?.statusText || `HTTP ${res?.status || ""}`.trim();
  }
  async function checkStatusOnce() {
    try {
      const lineId = localStorage.getItem("default_line_id");
      const r = await fetch(`http://127.0.0.1:5175/oauth/status?lineId=${lineId}`);
      const s = await r.json();
      return (r.ok && s && s.ok && s.hasAccessToken) ? s : null;
    } catch { return null; }
  }

  function onConnected() {
    const toaster = document.getElementById("toaster");
    if (toaster) {
      const div = document.createElement("div");
      div.className = "toast success";
      div.textContent = "Conectado à GoTo com sucesso.";
      toaster.appendChild(div);
      setTimeout(() => div.remove(), 2500);
    }
  }

  function connectGoTo() {
    const url = "http://127.0.0.1:5175/oauth/login";
    const w = window.open(
      url,
      "goto-oauth",
      "width=520,height=720,menubar=no,location=yes,resizable=yes,scrollbars=yes,status=no"
    );
    if (!w) {
      alert("Não foi possível abrir a janela de login (bloqueador de pop-up?)");
      return;
    }
    const tick = setInterval(async () => {
      const ok = await checkStatusOnce();
      if (ok) {
        clearInterval(tick);
        try { w.close(); } catch { }
        onConnected();
      } else if (w.closed) {
        clearInterval(tick);
      }
    }, 1200);
  }

  window.addEventListener("message", (event) => {
    if (event.data && event.data.type === "GOTO_LOGIN_SUCCESS") {
      const lineId = event.data.lineId;
      console.log("🚀 Recebido ID do Ramal via PostMessage:", lineId);
      localStorage.setItem("default_line_id", lineId);
      if (typeof onConnected === "function") {
        onConnected();
      }
    }
  });

  async function startCall(contact) {
    try {
      // 🚀 O NOVO "PINGO": Antes de ligar, atualizamos o status do ramal.
      // Isso substitui o setInterval de 10s com muito mais eficiência.
      if (typeof atualizarStatusInterface === "function") {
        await atualizarStatusInterface();
      }

      const lineIdParaUsar = contact.lineId || localStorage.getItem("default_line_id");

      if (!lineIdParaUsar || lineIdParaUsar === "undefined") {
        showToast("⚠️ Selecione um ramal padrão primeiro.", "error");
        return { ok: false, error: "Sem ramal" };
      }

      const body = {
        to: contact.phone,
        lineId: lineIdParaUsar,
        cnpj: contact.cnpj
      };

      const doFetch = (signal) =>
        fetch("http://127.0.0.1:5175/api/goto/fazer-ligacao", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal
        });

      const res = await withTimeout(doFetch, DEFAULT_TIMEOUT_MS);
      let data = {};
      try { data = await res.json(); } catch { }

      if (res.ok && data.ok) {
        return { ok: true, callId: data?.data?.initiatorId || data?.data?.id };
      }
      return { ok: false, error: mapErrorMessage(data, res) };
    } catch (e) {
      return { ok: false, error: String(e.message || e) };
    }
  }

  //Envia uma mensagem SMS via GoTo Messaging API
  async function sendSMS(contactPhone, messageText) {
    try {
      const lineId = localStorage.getItem("default_line_id");
      if (!lineId || lineId === "undefined") {
        return { ok: false, error: "Ramal não identificado para envio de SMS." };
      }

      const body = { to: contactPhone, body: messageText, lineId: lineId };
      const doFetch = (signal) =>
        fetch("http://127.0.0.1:5175/api/goto/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal
        });
      const res = await withTimeout(doFetch, 15000);
      let data = {};
      try { data = await res.json(); } catch { }

      if (res.ok) return { ok: true, data };
      return { ok: false, error: data.error || "Erro na API" };
    } catch (e) {
      return { ok: false, error: String(e.message || e) };
    }
  }
  window.addEventListener("message", (event) => {
    if (event.data && event.data.type === "GOTO_LOGIN_SUCCESS") {
      const idRecebido = event.data.lineId;
      console.log("🚀 Sucesso! ID do ramal recebido:", idRecebido);
      localStorage.setItem("default_line_id", idRecebido);
      if (typeof onConnected === "function") onConnected();
    }
  });

  async function atualizarStatusInterface() {
    // 🛡️ TRAVA DE SEGURANÇA: Se estiver em discagem em massa, o "pingo" é cancelado
    // Isso impede que o modal de ligação suma da tela.
    if (discandoAtualmente) {
      return;
    }
    if (typeof discandoAtualmente !== 'undefined' && discandoAtualmente) {
      console.log("⏳ Fila ativa: Pingo de status suspenso para evitar conflito visual.");
      return;
    }

    const led = document.getElementById("status-led");
    const texto = document.getElementById("status-texto");
    const lineId = localStorage.getItem("default_line_id");

    const setOffline = () => {
      if (led && texto) {
        led.style.background = "#ff4d4d";
        led.style.boxShadow = "0 0 5px #ff4d4d";

        texto.innerText = "GoTo Offline (Servidor ou Ramal Inativo)";
      }
    };

    const setOnline = (id) => {
      if (led && texto) {
        led.style.background = "#4CAF50";
        led.style.boxShadow = "0 0 10px #4CAF50";
        // Formata o ID para exibir apenas a parte inicial antes do hífen
        const displayId = id.includes('-') ? id.split('-')[0] : id;
        texto.innerHTML = `Ramal Ativo: <strong style="color:#4CAF50">${displayId}</strong>`;
      }
    };

    if (!lineId || lineId === "undefined") {
      return setOffline();
    }

    try {
      const response = await fetch(`http://127.0.0.1:5175/oauth/status?lineId=${lineId}`);
      const status = await response.json();

      if (status.ok && status.hasAccessToken) {
        setOnline(lineId);
      } else {
        setOffline();
      }
    } catch (error) {
      console.log("Servidor offline, mudando status para vermelho.");
      setOffline();
    }
  }

  // Inicializa o status assim que a página carrega
  document.addEventListener("DOMContentLoaded", atualizarStatusInterface);


  window.openWhatsApp = function (phone) {
    const cleanNumber = phone.replace(/\D/g, '');
    const finalNumber = cleanNumber.length <= 11 ? `55${cleanNumber}` : cleanNumber;
    window.open(`https://wa.me/${finalNumber}`, '_blank');
  };

  window.gotoApi = {
    connectGoTo,
    startCall,
    sendSMS
  };
})();