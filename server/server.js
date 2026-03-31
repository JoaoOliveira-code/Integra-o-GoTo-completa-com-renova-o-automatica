/* server/server.js */
import "dotenv/config";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import crypto from "crypto";
import fetch from "node-fetch";
import { GoToAuth, GoToCalls } from "./gotoClient.js";
const app = express();
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FILE_RESUMOS_JSON = path.join(__dirname, 'historico_backup.json');
const FILE_TOKENS_JSON = path.join(__dirname, 'tokens_backup.json');

// Coloque isso ANTES de todas as suas rotas app.post
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  if (req.method === 'OPTIONS') {
    const origem = req.headers.origin || '*';
    res.header('WebHook-Allowed-Origin', origem);
    res.header('Allow', 'GET, POST, OPTIONS');
    return res.status(200).end();
  }
  next();
});

// E garanta que a rota que vai receber os dados depois existe:
app.post('/api/goto/webhook', (req, res) => {
  // 1. Pega os dados que vieram da GoTo
  const dados = req.body;

  // 🛡️ FILTRO DE SEGURANÇA: Se não tiver o que a gente precisa, encerra aqui sem erro
  if (!dados || (!dados.phoneNumber && !dados.customerNumber)) {
    console.log("🤫 Webhook recebido, mas sem número de telefone. Ignorando para não bugar a interface.");
    return res.status(200).send("Ignorado com sucesso");
  }

  console.log("🔥 CHEGOU UM EVENTO VÁLIDO DA GOTO!");

  // 2. Se você tiver lógica de IA ou Socket.io aqui dentro, 
  // garanta que ela só rode se não houver erro nos dados.
  try {
    // Sua lógica de processar resumo...
  } catch (err) {
    console.error("❌ Erro ao processar dados do webhook:", err.message);
  }

  res.status(200).send("Recebido!");
});

const rawOrigins = process.env.CORS_ORIGIN || "";

app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

// 3. O RESTO DO CÓDIGO
app.use(helmet({
  crossOriginResourcePolicy: false,
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" }
}));
app.use(morgan("dev"));
app.use(express.json());
const auth = new GoToAuth(process.env);
const calls = new GoToCalls(process.env, auth);

// OAuth Flow 
let lastState = null;
let chaveiroDeTokens = {};
// 1. Tenta carregar os tokens que já estavam salvos
try {
  if (fs.existsSync(FILE_TOKENS_JSON)) {
    chaveiroDeTokens = JSON.parse(fs.readFileSync(FILE_TOKENS_JSON, 'utf8'));
    console.log("🔑 Cofre de tokens carregado com sucesso!");
  }
} catch (e) {
  console.error("Erro ao carregar o cofre de tokens:", e);
}

// 2. Função que tira uma "foto" das chaves e guarda no cofre
function persistirTokens() {
  fs.writeFileSync(FILE_TOKENS_JSON, JSON.stringify(chaveiroDeTokens, null, 2));
}

app.get("/oauth/login", (_req, res) => {
  try {
    lastState = crypto.randomBytes(16).toString("hex");
    const url = auth.buildAuthorizeUrl(lastState);
    return res.redirect(url);
  } catch (e) {
    return res.status(500).send("Falha ao iniciar OAuth: " + e.message);
  }
});

app.get("/oauth/callback", async (req, res) => {
  const { code, state, error } = req.query;
  if (error) return res.status(400).send(`OAuth error: ${error}`);
  if (lastState && state && state !== lastState) return res.status(400).send("State inválido.");
  try {
    const tokenData = await auth.exchangeCodeForToken(code);
    const accessToken = tokenData.access_token;

    // 🌟 PEGANDO A CHAVE MESTRE DE 30 DIAS
    const refreshToken = tokenData.refresh_token;

    const respLines = await fetch("https://api.goto.com/users/v1/lines", {
      headers: { "Authorization": `Bearer ${accessToken}` }
    });

    const linesData = await respLines.json();
    const minhalinha = linesData[0]?.lineId || linesData[0]?.id || (linesData.items && linesData.items[0]?.id);

    if (minhalinha) {
      //AGORA GUARDAMOS UM OBJETO COM AS DUAS CHAVES
      chaveiroDeTokens[minhalinha] = {
        access_token: accessToken,
        refresh_token: refreshToken
      };

      persistirTokens();

      console.log(`🎯 Linha identificada: ${minhalinha}`);
      return res.redirect(`http://127.0.0.1:5501/index.html?lineId=${minhalinha}`);

    } else {
      console.log("❌ Erro: Formato de resposta desconhecido:", JSON.stringify(linesData));
      return res.status(404).send("Não foi possível mapear o ID do seu ramal.");
    }
  } catch (e) {
    console.error("Erro no Callback:", e);
    return res.status(500).send("Erro interno ao processar login.");
  }
})

// Função para buscar uma chave nova sem o usuário saber
async function renovarTokenAutomaticamente(lineId) {
  const chaves = chaveiroDeTokens[lineId];

  // Se não tem chave mestre salva, não tem o que fazer
  if (!chaves || !chaves.refresh_token) return null;

  console.log(`♻️ Chave vencida! Tentando renovar silenciosamente para o ramal ${lineId}...`);

  try {
    // A maioria dos módulos 'auth' tem uma função pronta para isso.
    // Se o seu objeto 'auth' tiver, seria algo como:
    const novosTokens = await auth.refreshToken(chaves.refresh_token);

    // Atualiza o chaveiro com as chaves novinhas!
    chaveiroDeTokens[lineId] = {
      access_token: novosTokens.access_token,
      refresh_token: novosTokens.refresh_token || chaves.refresh_token // As vezes a GoTo manda um refresh_token novo também
    };

    persistirTokens();

    console.log(`✅ Token renovado com sucesso para ${lineId}!`);
    return chaveiroDeTokens[lineId].access_token;

  } catch (erro) {
    console.error(`❌ Falha ao renovar o token do ramal ${lineId}:`, erro);
    return null;
  }
}

app.get("/oauth/status", (req, res) => {
  try {
    const { lineId } = req.query;

    // Se o frontend mandou qual é o ramal, olhamos direto no nosso cofre!
    if (lineId) {
      const chaves = chaveiroDeTokens[lineId];
      return res.json({
        ok: true,
        hasAccessToken: !!(chaves && (chaves.access_token || chaves)), // Tem chave rápida?
        hasRefreshToken: !!(chaves && chaves.refresh_token)          // Tem chave mestre?
      });
    }

    // Fallback: se não mandar ramal, usa o padrão antigo
    return res.json({ ok: true, ...auth.getTokenStatus() });
  }
  catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

//API: Chamadas  
app.post("/api/goto/fazer-ligacao", async (req, res) => {
  try {
    const { to, lineId, cnpj } = req.body || {};
    console.log(`🔎 Tentando ligar para o ramal: ${lineId}`);

    // 1. Pega o pacote de chaves
    let chaves = chaveiroDeTokens[lineId];
    console.log(`🔑 Token encontrado no chaveiro? ${chaves ? "SIM" : "NÃO"}`);

    if (!chaves) {
      return res.status(401).json({
        error: "Token não encontrado para este ramal. Faça login novamente."
      });
    }

    // 2. Extrai APENAS a chave rápida (suporta o formato novo e o antigo)
    let accessTokenAtual = chaves.access_token || chaves;

    const payload = { dialString: to, from: { lineId: lineId } };

    // 📞 PRIMEIRA TENTATIVA DE LIGAÇÃO
    let result = await calls.initiateCall(payload, accessTokenAtual);

    // ♻️ O MOTOR DE RENOVAÇÃO AUTOMÁTICA
    if (!result.ok && result.status === 401) {
      console.log(`⚠️ A chave de 1 hora venceu para o ramal ${lineId}. Tentando renovar...`);

      // Aciona a função que criamos para pegar um token novo
      const novoAccessToken = await renovarTokenAutomaticamente(lineId);

      if (novoAccessToken) {
        console.log("🚀 Chave renovada com sucesso! Disparando a ligação novamente...");
        // 📞 SEGUNDA TENTATIVA (Com a chave nova)
        result = await calls.initiateCall(payload, novoAccessToken);
      } else {
        console.log("❌ Não foi possível renovar a chave mestre.");
        return res.status(401).json({ error: "Sessão expirada. Por favor, conecte na GoTo novamente." });
      }
    }

    // 3. Se a ligação deu certo (seja na 1ª ou na 2ª tentativa), salva a ponte
    if (result.ok && cnpj) {
      ponteDeContratos[to] = cnpj;
      persistirDados();
      console.log(`✅ Ligação iniciada e ponte de contratos salva para o CNPJ: ${cnpj}`);
    }

    return res.status(result.status || 200).json({ ok: result.ok, data: result.data });

  } catch (e) {
    console.error("❌ Erro fatal no fazer-ligacao:", e);
    return res.status(500).json({ ok: false, error: e.message });
  }
});

// WhatsApp via GoTo API
app.post("/api/goto/whatsapp", async (req, res) => {
  console.log("Recebi pedido de sincronização para:", req.body.name);
  try {
    const { name, phone } = req.body;
    const token = await auth.getToken();
    const cleanPhone = phone.replace(/\D/g, "");
    const response = await fetch("https://api.goto.com/contacts/v1/contacts", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        firstName: name.split(' ')[0],
        lastName: name.split(' ').slice(1).join(' ') || "(UseCorp)",
        phoneNumbers: [{
          number: cleanPhone,
          type: "MOBILE"
        }]
      })
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok || response.status === 409) {
      console.log("✅ Contato sincronizado com sucesso!");
      return res.status(200).json({ ok: true });
    } else {
      console.error("❌ Erro na GoTo:", data);
      return res.status(response.status).json({ ok: false, error: data });
    }
  } catch (e) {
    console.error("❌ Erro interno:", e.message);
    return res.status(500).json({ ok: false, error: e.message });
  }
});

// API: Listar Linhas 
app.get("/api/goto/lines", async (req, res) => {
  try {
    let { lineId } = req.query;

    // Se o frontend não mandou, o servidor tenta pegar qualquer um que exista no cofre
    if (!lineId) {
      const idsDisponiveis = Object.keys(chaveiroDeTokens);
      if (idsDisponiveis.length > 0) {
        lineId = idsDisponiveis[0];
      } else {
        return res.status(400).json({ ok: false, error: "Nenhum ramal conectado no servidor." });
      }
    }

    // 2. Busca no nosso cofre blindado
    let chaves = chaveiroDeTokens[lineId];
    if (!chaves) {
      return res.status(401).json({ ok: false, error: "Sessão não encontrada no cofre." });
    }

    // 3. Extrai apenas a chave rápida
    let tokenParaUsar = chaves.access_token || chaves;

    // 📞 PRIMEIRA TENTATIVA de buscar os ramais
    let r = await fetch("https://api.goto.com/users/v1/lines", {
      headers: { "Authorization": `Bearer ${tokenParaUsar}`, "Accept": "application/json" }
    });

    // ♻️ O MOTOR DE RENOVAÇÃO AUTOMÁTICA ENTRA AQUI
    if (r.status === 401) {
      console.log(`⚠️ Token vencido na busca de ramais. Renovando para ${lineId}...`);

      tokenParaUsar = await renovarTokenAutomaticamente(lineId);

      if (!tokenParaUsar) {
        return res.status(401).json({ ok: false, error: "Sessão expirada. Faça login novamente." });
      }

      // Tenta de novo com a chave novinha!
      r = await fetch("https://api.goto.com/users/v1/lines", {
        headers: { "Authorization": `Bearer ${tokenParaUsar}`, "Accept": "application/json" }
      });
    }

    if (r.ok) {
      const data = await r.json();
      const items = Array.isArray(data) ? data : (data.lines || []);
      if (items.length) {
        const lines = items.map(ln => ({ lineId: ln.id || ln.lineId, lineNumber: ln.number, lineName: ln.name }));
        return res.json({ ok: true, source: "self", lines });
      }
    }

    // Se a primeira API da GoTo falhou, ele tenta o seu Fallback de Admin usando a MESMA chave válida
    const meResp = await fetch(process.env.GOTO_ADMIN_ME_URL || "https://api.getgo.com/admin/rest/v1/me", {
      headers: { "Authorization": `Bearer ${tokenParaUsar}`, "Accept": "application/json" }
    });

    if (meResp.ok) {
      const me = await meResp.json();
      const accountKey = me?.accounts?.[0]?.key;
      if (accountKey) {
        const usersResp = await fetch(`https://api.goto.com/users/v1/users?accountKey=${accountKey}`, {
          headers: { "Authorization": `Bearer ${tokenParaUsar}` }
        });
        const usersData = await usersResp.json();
        const lines = [];
        (usersData.items || []).forEach(u => {
          (u.lines || []).forEach(l => lines.push({ lineId: l.id, lineNumber: l.number, lineName: l.name, userEmail: u.email }));
        });
        return res.json({ ok: true, source: "admin", lines });
      }
    }

    return res.status(404).json({ ok: false, error: "Nenhuma linha encontrada nos endpoints." });

  } catch (e) {
    console.error("Erro no /api/goto/lines:", e);
    return res.status(500).json({ ok: false, error: e.message });
  }
});

app.get("/api/goto/check-auth", async (req, res) => {
  try {
    const token = await auth.getToken();
    const resp = await fetch("https://api.goto.com/messaging/v1/numbers", {
      headers: { "Authorization": `Bearer ${token}` }
    });
    const data = await resp.json();
    res.json({
      message: "Verificando permissões de WhatsApp",
      authorizedNumbers: data,
      tokenPreview: token.substring(0, 10) + "..."
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


app.get("/api/goto/call-status/:callId", async (req, res) => {
  try {
    const token = await auth.getToken();
    const { callId } = req.params;
    const resp = await fetch(`https://api.goto.com/voice/v1/call/${callId}`, {
      headers: { "Authorization": `Bearer ${token}` }
    });
    if (resp.status === 404) {
      return res.json({ active: false });
    }
    const data = await resp.json();
    const active = data.status === "TALKING" || data.status === "RINGING";
    return res.json({ active });
  } catch (e) {
    res.json({ active: false, error: e.message });
  }
});

// Função para carregar dados salvos
function carregarDadosSalvos() {
  try {
    if (fs.existsSync(FILE_RESUMOS_JSON)) {
      return JSON.parse(fs.readFileSync(FILE_RESUMOS_JSON, 'utf8'));
    }
  } catch (e) { console.error("Erro ao carregar backup:", e); }
  return null;
}
const backup = carregarDadosSalvos();
let baseDeResumos = backup?.baseDeResumos || {};
let ponteDeContratos = backup?.ponteDeContratos || {};
let historicoPorCNPJ = backup?.historicoPorCNPJ || {};

app.post('/api/goto/calls', (req, res) => {
  const data = req.body;
  if (data.type === "REPORT_SUMMARY" && data.content) {
    const c = data.content;
    const telefoneCliente = c.participants?.[0]?.number;
    const cnpjDoCliente = ponteDeContratos[telefoneCliente];
    if (cnpjDoCliente) {
      if (!historicoPorCNPJ[cnpjDoCliente]) {
        historicoPorCNPJ[cnpjDoCliente] = [];
      }
      historicoPorCNPJ[cnpjDoCliente].push({
        agente: c.caller?.name || "Desconhecido",
        telefone: telefoneCliente,
        resumo: c.aiAnalysis?.summary || "Sem resumo disponível",
        dataHora: new Date().toLocaleString('pt-BR')
      });
      persistirDados();
      console.log(`✅ Resumo arquivado e salvo no backup para o CNPJ: ${cnpjDoCliente}`);
      return res.status(200).send("Resumo Processado e Salvo!");
    } else {
      console.log(`⚠️ Resumo chegou, mas sem CNPJ na ponte para o telefone ${telefoneCliente}`);
      return res.status(404).send("Telefone não encontrado na ponte de contratos.");
    }
  }
  return res.status(200).send("Recebido (sem sumário)!");
});

// Rota para o Frontend buscar o resumo dele
app.get('/api/goto/meu-resumo', (req, res) => {
  const email = req.query.email;
  if (!email) return res.status(400).json({ ok: false, error: "E-mail necessário" });

  const dado = baseDeResumos[email];
  if (dado) {
    res.json({ ok: true, data: dado });
  } else {
    res.json({ ok: false, error: "Nenhum resumo encontrado para este e-mail." });
  }
});

// 2. ROTA PARA ATIVAR A AUTOMAÇÃO (Executar 1x no Postman)
app.post('/api/goto/ativar-automacao', async (req, res) => {
  try {
    const token = await auth.getToken();
    const url = 'https://api.goto.com/notification-channel/v1/channels/usecorp-resumos';
    const corpoCanal = {
      channelType: "Webhook",
      webhookChannelData: {
        webhook: {
          url: "https://garry-dentinal-dorcas.ngrok-free.dev/api/goto/calls" //Aqui se coloca o endereço gerado pelo NGROK
        }
      }
    };
    console.log(`[GoTo] Criando canal de notificações oficial da UseCorp...`);
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(corpoCanal)
    });
    const data = await response.json();
    if (response.status === 201 || response.ok) {
      return res.json({
        ok: true,
        channelId: data.channelId,
        msg: "✅ SUCESSO ABSOLUTO! O canal da UseCorp nasceu."
      });
    }
    res.status(response.status).json({ ok: false, data });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

// 3. ROTA PARA ASSINAR OS EVENTOS (AGORA NA PORTA CERTA!)
app.post('/api/goto/assinar-eventos', async (req, res) => {
  try {
    const token = await auth.getToken();
    const accountKey = "7439552298653691304"; // ID da UseCorp
    const meuCanal = "Webhook.5e4b1df6-de48-4e39-b74c-48d4d28cf45f";
    const url = `https://api.goto.com/call-events-report/v1/subscriptions`;
    const corpoAssinatura = {
      channelId: meuCanal,
      eventTypes: ["REPORT_SUMMARY"],
      accountKeys: [accountKey]
    };
    console.log(`[GoTo] Ligando o túnel aos resumos das ligações da UseCorp...`);
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(corpoAssinatura)
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : {};
    if (response.ok) {
      return res.json({
        ok: true,
        msg: "✅ SUCESSO! A assinatura foi cravada. A Maria Luiza já pode testar!",
        debug: data
      });
    }
    res.status(response.status).json({ ok: false, data });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

// 3. O WEBHOOK (A "Orelha" do seu sistema)
app.post('/api/goto/webhook', (req, res) => {
  const evento = req.body;

  console.log("🔥 [GoTo Webhook] NOVA NOTIFICAÇÃO RECEBIDA!");

  if (evento && evento.type) {
    console.log("Tipo do Evento:", evento.type);

    if (evento.type === "recording.v1.transcriptions.created") {
      console.log(`✅ Resumo pronto para a conversa: ${evento.conversationId}`);
    } else {
      console.log(JSON.stringify(evento, null, 2));
    }
  } else {
    console.log("Evento recebido sem formato claro:", evento);
  }
  res.status(200).send("Recebido com sucesso pela UseCorp!");
});

// API: Buscar Histórico do Mini-CRM por CNPJ
app.get('/api/goto/historico-contrato', (req, res) => {
  const { cnpj } = req.query;
  console.log(`📡 Servidor recebeu pedido de histórico para o CNPJ: ${cnpj}`);
  const historico = historicoPorCNPJ[cnpj] || [];
  return res.json({
    ok: true,
    data: historico
  });
});

function persistirDados() {
  const dadosParaSalvar = {
    baseDeResumos,
    ponteDeContratos,
    historicoPorCNPJ
  };
  fs.writeFileSync(FILE_RESUMOS_JSON, JSON.stringify(dadosParaSalvar, null, 2));
}

// START SERVER
const PORT = Number(process.env.PORT || 5175);
app.listen(PORT, () => console.log(`Servidor rodando em http://localhost:${PORT}`));