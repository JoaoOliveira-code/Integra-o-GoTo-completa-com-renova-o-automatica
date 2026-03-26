/* app.js — controladores da UI */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const form = $("#contactForm");
const idInput = $("#contactId");
const nameInput = $("#name");
const cnpjInput = $("#cnpj");
const phoneInput = $("#phone");
const phone2Input = $("#phone2");
const emailInput = $("#email");
const tbody = $("#contactsTbody");
const emptyState = $("#emptyState");
const searchInput = $("#search");
const toaster = $("#toaster");
const themeToggle = $("#themeToggle");
const confirmDialog = $("#confirmDialog");
const confirmMessage = $("#confirmMessage");
const openLinhasBtn = document.getElementById("openLinhasPanel");
const linhasPanel = document.getElementById("linhasPanel");
const btnCarregar = document.getElementById("btnCarregarLinhas");
const linhasStatus = document.getElementById("linhasStatus");
const listaLinhas = document.getElementById("listaLinhas");
const emailsDosAgentes = {
  "1011": "joao.oliveira@usecorp.co",
  "1006": "etienne.masredon@usecorp.co",
  "1007": "luiza.domingos@usecorp.co",
  "1002": "vanessa.sousa@usecorp.co",
  "1018": "karina.martins@usecorp.co",
  "1008": "henrique.gomes@usecorp.co",
  "1003": "aline.kochhann@usecorp.co",
  "1010": "victor.hugo@juntoscampus.com",
  "1005": "rosangela.soares@usecorp.co",
  "1001": "erica.silva@usecorp.co",
  "1000": "amarilis.lamin@usecorp.co",
  "1009": "allan.cesar@usecorp.co",
  "1012": "maria.lourdes@usecorp.co",
  "1004": "kelly.lima@usecorp.co"
};

let deletingId = null;
let filaDiscagem = [];
let discandoAtualmente = false;

function showToast(message, type = "info", timeout = 2800) {
  const div = document.createElement("div");
  div.className = `toast ${type}`;
  div.textContent = message;
  toaster.appendChild(div);
  const t = setTimeout(() => {
    div.remove();
    clearTimeout(t);
  }, timeout);
}

function setErrors(errors) {
  if ($("#err-name")) $("#err-name").textContent = errors.name || "";
  if ($("#err-cnpj")) $("#err-cnpj").textContent = errors.cnpj || "";
  if ($("#err-phone")) $("#err-phone").textContent = errors.phone || "";
  if ($("#err-phone2")) $("#err-phone2").textContent = errors.phone2 || "";
  if ($("#err-email")) $("#err-email").textContent = errors.email || "";
}

function clearErrors() { setErrors({}); }

// MANTENDO A COMUNICAÇÃO COM O SERVER.JS
async function executarLigacao(btn, contact, numeroEscolhido) {
  const lineId = localStorage.getItem("default_line_id");
  btn.disabled = true;
  const oldText = btn.innerText;
  btn.innerText = "Ligando…";
  const contatoParaApi = { ...contact, phone: numeroEscolhido };
  try {
    const res = await window.gotoApi.startCall(contatoParaApi);
    if (res.ok) {
      showToast(`Ligação iniciada: ${contact.name} (${numeroEscolhido})`, "success");

      // 🌟 SALVA NA MEMÓRIA
      localStorage.setItem("ultimo_cnpj_ligacao", contact.cnpj);
      localStorage.setItem("ultimo_nome_ligacao", contact.name);

      // ATUALIZA O BOTÃO NA HORA
      const btnResumo = document.getElementById("btnUltimoResumo");
      if (btnResumo) {
        btnResumo.style.display = "inline-block";
        btnResumo.textContent = `✨ Histórico: ${contact.name}`;
        btnResumo.onclick = () => window.buscarHistoricoPorCNPJ(contact.cnpj, contact.name);
      }
    } else {
      showToast(`Falha na ligação: ${res.error}`, "error");
    }
  } catch (e) {
    showToast("Falha ao iniciar a ligação.", "error");
  } finally {
    btn.disabled = false;
    btn.innerText = oldText;
  }
}

// A função DEVE ser window. para o botão HTML conseguir enxergar ela
window.buscarHistoricoPorCNPJ = async function (cnpj, nomeCliente) {
  console.log(`🔍 Iniciando busca de histórico para: ${nomeCliente} (CNPJ: ${cnpj})`);

  try {
    const resposta = await fetch(`http://127.0.0.1:5175/api/goto/historico-contrato?cnpj=${cnpj}`);
    const resultado = await resposta.json();

    // Puxa os elementos do nosso novo Modal Bonito
    const modal = document.getElementById("modalResumosIA");
    const lista = document.getElementById("conteudoListaResumos");
    const titulo = document.getElementById("tituloModalResumo");

    if (!modal || !lista) return console.error("❌ HTML do Modal não encontrado!");

    // Atualiza o título com o nome do cliente
    titulo.innerText = `✨ Resumos IA: ${nomeCliente}`;

    // Limpa o modal antes de colocar coisas novas
    lista.innerHTML = "";

    if (resultado.ok && resultado.data && resultado.data.length > 0) {
      // Inverte para o mais recente aparecer primeiro e desenha na tela
      resultado.data.reverse().forEach(item => {
        lista.innerHTML += `
                    <div style="background: #2a2a3d; padding: 15px; margin-bottom: 15px; border-radius: 8px; border-left: 5px solid #4CAF50; box-shadow: 0 2px 5px rgba(0,0,0,0.2);">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; border-bottom: 1px solid #3f3f5a; padding-bottom: 8px;">
                            <strong style="color: #4CAF50; font-size: 14px;">👤 Agente: ${item.agente}</strong>
                            <span style="color: #aaa; font-size: 12px; background: #1e1e2e; padding: 3px 8px; border-radius: 12px;">📅 ${item.dataHora}</span>
                        </div>
                        <p style="margin: 0; color: #eee; font-size: 14px; line-height: 1.6; white-space: pre-wrap;">${item.resumo}</p>
                    </div>`;
      });
    } else {
      lista.innerHTML = `
                <div style="text-align: center; padding: 40px 20px;">
                    <p style="color: #888; font-size: 16px;">Nenhum histórico encontrado para este cliente ainda.</p>
                </div>`;
    }

    // Abre a janela perfeitamente centralizada na tela!
    modal.style.display = "flex";

  } catch (erro) {
    console.error("❌ Erro ao buscar histórico:", erro);
    alert("Erro ao conectar com o servidor para buscar os resumos.");
  }
};


// Função auxiliar para copiar e abrir GoTo
async function handleZapCopy(number) {
  const clean = (number || "").replace(/\D/g, "");
  try {
    await navigator.clipboard.writeText(clean);
    window.open("https://app.goto.com/inbox/conversations/new", "_blank");
    showToast(`Número ${clean} copiado!`, "success");
  } catch (err) {
    window.open("https://app.goto.com/inbox/conversations/new", "_blank");
  }
}

// Função para processar a fila
async function processarProximaChamada() {
  if (filaDiscagem.length === 0) {
    discandoAtualmente = false;
    const btnMain = document.getElementById("btnIniciarFila");
    if (btnMain) btnMain.innerText = "🚀 Iniciar Discagem em Massa";
    showToast("Campanha finalizada!", "success");
    return;
  }
  const contato = filaDiscagem.shift();
  try {
    // Chamamos a sua função original para disparar a ligação
    await window.gotoApi.startCall({ ...contato, phone: contato.phone });
    showToast(`Ligando para ${contato.name}...`, "info");
    confirmMessage.innerHTML = `
            <div style="text-align:center; padding:20px; min-width:300px;">
                <h3 style="margin-bottom:15px; color:var(--text-primary);">📞 Em ligação: ${contato.name}</h3>
                <p style="margin-bottom:20px; font-size:0.9em;">Fale com o cliente. Quando terminar, clique no botão abaixo para chamar o próximo.</p>
                <button id="btnProximoFila" class="btn primary" style="width:100%; padding:15px; font-weight:bold; background:#4caf50; border:none; cursor:pointer; border-radius:8px;">
                    ✅ FINALIZAR E CHAMAR PRÓXIMO
                </button>
            </div>
        `;
    const btnAcoesOriginal = confirmDialog.querySelectorAll('button');
    btnAcoesOriginal.forEach(b => {
      if (b.id !== "btnProximoFila") b.style.display = 'none';
    });

    confirmDialog.showModal();

    document.getElementById("btnProximoFila").onclick = () => {
      confirmDialog.close();
      showToast("Aguardando 3s para o próximo...", "info");
      setTimeout(processarProximaChamada, 3000);
    };
  } catch (e) {
    showToast("Erro ao processar contato. Pulando...", "error");
    setTimeout(processarProximaChamada, 2000);
  }
}

/* app.js — Discagem em Massa */
const btnIniciarFila = document.getElementById("btnIniciarFila");
if (btnIniciarFila) {
  btnIniciarFila.onclick = async () => {
    const todosContatos = StorageAPI.readAll();
    if (todosContatos.length === 0) return showToast("Nenhum contato disponível.", "warning");
    let linhasDisponiveis = [];
    try {
      const resp = await fetch("http://127.0.0.1:5175/api/goto/lines");
      const data = await resp.json();
      linhasDisponiveis = data.ok ? data.lines : [];
    } catch (e) {
      console.error("Erro ao buscar linhas para o modal", e);
    }
    const linhaPadraoId = localStorage.getItem("default_line_id");
    let opcoesLinhas = `<option value="">-- Selecione o Sócio --</option>`;
    linhasDisponiveis.forEach(ln => {
      if (ln.lineId !== linhaPadraoId) {
        opcoesLinhas += `<option value="${ln.lineId}">${ln.lineName || 'Sem Nome'} (${ln.lineNumber || 'ID:' + ln.lineId.substring(0, 4)})</option>`;
      }
    });
    let listaHtml = `
    <div style="text-align:left; padding:5px; color: #e0e0e0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;">
        <h3 style="margin: 0 0 20px 0; font-size: 1.2rem; color: #fff; border-bottom: 2px solid #6200ee; padding-bottom: 8px;">🚀 Configurar Campanha</h3>
        
        <div style="margin-bottom: 20px;">
            <label style="display: block; font-size: 0.85rem; color: #bbb; margin-bottom: 8px;">Modo de Operação</label>
            <select id="modoDistribuicao" style="width:100%; padding:12px; background:#2c2c2c; color:#fff; border:1px solid #444; border-radius:8px; outline:none; cursor:pointer;">
                <option value="individual">👤 Somente eu (Linha Atual)</option>
                <option value="dividir">🤝 Dividir com Sócio (2 Linhas)</option>
            </select>
        </div>

        <div id="camposSegundaLinha" style="display:none; margin-bottom:20px; padding:15px; background:#252525; border-radius:10px; border:1px dashed #555;">
            <label style="display: block; font-size: 0.85rem; color: #bbb; margin-bottom: 8px;">Selecione o Sócio</label>
            <select id="idLinha2" style="width:100%; padding:10px; background:#1a1a1a; color:#fff; border:1px solid #444; border-radius:6px; outline:none;">
                ${opcoesLinhas}
            </select>
        </div>

        <label style="display: block; font-size: 0.85rem; color: #bbb; margin-bottom: 8px;">Contatos Selecionados</label>
        <div style="max-height:220px; overflow-y:auto; border:1px solid #333; border-radius:10px; background:#1a1a1a; padding:5px;">
`;
    todosContatos.forEach(c => {
      listaHtml += `
        <label class="item-fila" style="display:flex; align-items:center; gap:12px; padding:10px; margin-bottom:4px; border-radius:6px; cursor:pointer; transition: background 0.2s;">
            <input type="checkbox" class="fila-check" data-id="${c.id}" checked style="accent-color: #6200ee; width:18px; height:18px;">
            <div style="display:flex; flex-direction:column;">
                <span style="font-weight:500; color:#eee;">${c.name}</span>
                <span style="font-size:0.75rem; color:#888;">${c.phone}</span>
            </div>
        </label>
    `;
    });
    listaHtml += `
        </div>
        <button id="btnComecarMassa" class="btn primary" style="width:100%; margin-top:25px; padding:15px; font-size:1rem; font-weight:bold; letter-spacing:1px; border-radius:10px; box-shadow: 0 4px 15px rgba(98, 0, 238, 0.3);">
            INICIAR CHAMADAS
        </button>
    </div>
`;
    confirmMessage.innerHTML = listaHtml;
    $$("button", confirmDialog).forEach(b => { if (b.id !== "btnComecarMassa") b.style.display = 'none'; });
    confirmDialog.showModal();
    const selectModo = document.getElementById("modoDistribuicao");
    const divLinha2 = document.getElementById("camposSegundaLinha");
    selectModo.onchange = () => { divLinha2.style.display = selectModo.value === "dividir" ? "block" : "none"; };

    document.getElementById("btnComecarMassa").onclick = () => {
      const ids = [...document.querySelectorAll(".fila-check:checked")].map(i => i.dataset.id);
      if (ids.length === 0) return showToast("Selecione alguém!", "warning");
      const contatosSelecionados = todosContatos.filter(c => ids.includes(c.id));
      const modo = selectModo.value;
      const linha2Id = document.getElementById("idLinha2").value;
      if (modo === "dividir" && !linha2Id) {
        return showToast("Selecione um sócio na lista!", "warning");
      }
      filaDiscagem = contatosSelecionados.map((contato, index) => {
        const linhaParaEste = (modo === "dividir" && index % 2 !== 0) ? linha2Id : linhaPadraoId;
        return { ...contato, lineIdParaUso: linhaParaEste };
      });
      confirmDialog.close();
      processarProximaChamada();
    };
  };
}

function renderTable(list) {
  tbody.innerHTML = "";
  if (!list.length) {
    emptyState.hidden = false;
    return;
  }
  emptyState.hidden = true;
  const sorted = list.slice().sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
  for (const c of sorted) {
    const tr = document.createElement("tr");
    const tdName = document.createElement("td");
    tdName.textContent = c.name || "";
    const tdCnpj = document.createElement("td");
    tdCnpj.textContent = Validation.formatCNPJ(c.cnpj || "");
    const tdPhone = document.createElement("td");
    tdPhone.innerHTML = `
      ${c.phone || ""}
      ${c.phone2 ? `<br><small style="opacity:0.7; font-size: 0.85em;">${c.phone2}</small>` : ""}
    `;
    const tdEmail = document.createElement("td");
    tdEmail.textContent = c.email || "";
    const tdActions = document.createElement("td");
    tdActions.className = "col-actions";
    const actions = document.createElement("div");
    actions.className = "row-actions";
    const callBtn = document.createElement("button");
    callBtn.className = "btn primary";
    callBtn.innerText = "Ligar";
    callBtn.dataset.action = "call";
    callBtn.dataset.id = c.id;
    const editBtn = document.createElement("button");
    editBtn.className = "btn";
    editBtn.innerText = "Editar";
    editBtn.dataset.action = "edit";
    editBtn.dataset.id = c.id;
    const delBtn = document.createElement("button");
    delBtn.className = "btn danger";
    delBtn.innerText = "Excluir";
    delBtn.dataset.action = "delete";
    delBtn.dataset.id = c.id;

    // BOTÃO WHATSAPP UNIFICADO
    const waBtn = document.createElement("button");
    waBtn.className = "btn-whatsapp";
    waBtn.innerHTML = "<span>Zap UseCorp</span>";
    waBtn.onclick = async () => {
      if (!c.phone2) {
        handleZapCopy(c.phone);
      } else {
        deletingId = null;
        confirmMessage.innerHTML = `
          <div style="text-align:center;">
            <p>Qual número deseja copiar para o WhatsApp?</p>
            <button id="optZap1" class="btn primary" style="width:100%; margin-bottom:10px;">Copiar Principal: ${c.phone}</button>
            <button id="optZap2" class="btn primary" style="width:100%;">Copiar Secundário: ${c.phone2}</button>
          </div>
        `;
        const btnConfirmOriginal = confirmDialog.querySelector('button[value="confirm"]');
        if (btnConfirmOriginal) btnConfirmOriginal.style.display = 'none';

        confirmDialog.showModal();

        $("#optZap1").onclick = () => { confirmDialog.close(); handleZapCopy(c.phone); };
        $("#optZap2").onclick = () => { confirmDialog.close(); handleZapCopy(c.phone2); };
      }
    };

    actions.append(callBtn, editBtn, delBtn, waBtn);
    tdActions.appendChild(actions);
    tr.append(tdName, tdCnpj, tdPhone, tdEmail, tdActions);
    tbody.appendChild(tr);
  }
}

function refreshTable() {
  const q = (searchInput.value || "").trim().toLowerCase();
  const list = StorageAPI.readAll();
  const filtered = !q ? list : list.filter((c) => {
    return (
      (c.name || "").toLowerCase().includes(q) ||
      (c.email || "").toLowerCase().includes(q) ||
      (c.phone || "").toLowerCase().includes(q) ||
      (c.phone2 || "").toLowerCase().includes(q)
    );
  });
  renderTable(filtered);
}

function resetForm() {
  idInput.value = "";
  form.reset();
  clearErrors();
  $("#form-title").textContent = "Cadastrar contato";
  $("#saveBtn").textContent = "Salvar";
  nameInput.focus();
}
form.addEventListener("submit", (ev) => {
  ev.preventDefault();
  clearErrors();
  const raw = {
    id: idInput.value || null,
    name: Validation.cleanName(nameInput.value),
    cnpj: Validation.onlyDigits(cnpjInput.value),
    phone: phoneInput.value,
    phone2: phone2Input.value,
    email: (emailInput.value || "").trim(),
  };

  const { errors, normalizedPhone } = Validation.validateContactFields(raw);
  if (Object.keys(errors).length) {
    setErrors(errors);
    return;
  }
  raw.phone = normalizedPhone;
  if (raw.id) {
    StorageAPI.updateContact(raw.id, raw);
    showToast("Atualizado!", "success");
  } else {
    StorageAPI.addContact(raw);
    showToast("Salvo!", "success");
  }
  resetForm();
  refreshTable();
});

// ATUALIZADO: Usando .closest() para os botões nunca pararem de funcionar
tbody.addEventListener("click", async (ev) => {
  const btn = ev.target.closest("button[data-action]");
  if (!btn) return;
  const id = btn.dataset.id;
  const action = btn.dataset.action;
  const contact = StorageAPI.getContact(id);
  if (!contact) return;
  if (action === "edit") {
    idInput.value = contact.id;
    nameInput.value = contact.name;
    cnpjInput.value = Validation.formatCNPJ(contact.cnpj);
    phoneInput.value = contact.phone;
    phone2Input.value = contact.phone2 || "";
    emailInput.value = contact.email;
    $("#form-title").textContent = "Editar contato";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (action === "delete") {
    deletingId = id;
    confirmMessage.innerHTML = `Excluir "<strong>${contact.name}</strong>"?`;
    confirmDialog.showModal();
  }
  if (action === "call") {
    if (!contact.phone2) {
      executarLigacao(btn, contact, contact.phone);
    } else {
      deletingId = null;
      confirmMessage.innerHTML = `
        <div style="text-align:center;">
          <p>Para qual número deseja ligar?</p>
          <button id="optPhone1" class="btn primary" style="width:100%; margin-bottom:10px;">Principal: ${contact.phone}</button>
          <button id="optPhone2" class="btn primary" style="width:100%;">Secundário: ${contact.phone2}</button>
        </div>
      `;
      const btnConfirmOriginal = confirmDialog.querySelector('button[value="confirm"]');
      if (btnConfirmOriginal) btnConfirmOriginal.style.display = 'none';
      confirmDialog.showModal();
      $("#optPhone1").onclick = () => { confirmDialog.close(); executarLigacao(btn, contact, contact.phone); };
      $("#optPhone2").onclick = () => { confirmDialog.close(); executarLigacao(btn, contact, contact.phone2); };
    }
  }
});

confirmDialog.addEventListener("close", () => {
  const btnConfirmOriginal = confirmDialog.querySelector('button[value="confirm"]');
  if (btnConfirmOriginal) btnConfirmOriginal.style.display = 'inline-block';

  if (confirmDialog.returnValue === "confirm" && deletingId) {
    StorageAPI.deleteContact(deletingId);
    refreshTable();
  }
  deletingId = null;
  confirmMessage.textContent = "";
});

// TEMA
(function setupTheme() {
  const KEY = "themeToggle";
  const apply = (theme) => {
    document.documentElement.dataset.theme = theme;
    themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
  };
  const saved = localStorage.getItem(KEY);
  if (saved) apply(saved);
  themeToggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem(KEY, next);
    apply(next);
  });
})();

// PAINEL DE LINHAS
if (openLinhasBtn && linhasPanel) {
  openLinhasBtn.addEventListener("click", () => {
    const isHidden = (linhasPanel.style.display === "none" || linhasPanel.style.display === "");
    linhasPanel.style.display = isHidden ? "block" : "none";
  });
}
if (btnCarregar && listaLinhas) {
  btnCarregar.addEventListener("click", async () => {
    linhasStatus.innerText = "Carregando...";
    listaLinhas.innerHTML = "";
    try {
      const lineId = localStorage.getItem("default_line_id");

      // ÚNICA MUDANÇA: 'resposta' virou 'resp' para bater com as linhas de baixo
      const resp = await fetch(`http://127.0.0.1:5175/api/goto/lines?lineId=${lineId}`);
      const data = await resp.json();

      if (!resp.ok || !data.ok) throw new Error(data.error || "Erro API");
      linhasStatus.innerText = `${data.lines.length} linha(s) encontrada(s).`;
      data.lines.forEach(ln => {
        const isDefault = localStorage.getItem("default_line_id") === ln.lineId;
        const li = document.createElement("li");
        li.className = "line-item";
        li.innerHTML = `<strong>${ln.lineName || "Sem nome"}</strong><br><small>${ln.lineId}</small><br><button class="btn small ${isDefault ? "secondary" : "primary"}" data-lineid="${ln.lineId}">${isDefault ? "✔ Padrão" : "Definir Padrão"}</button>`;
        listaLinhas.appendChild(li);
      });
      listaLinhas.querySelectorAll("button[data-lineid]").forEach(b => {
        b.onclick = () => {
          localStorage.setItem("default_line_id", b.dataset.lineid);
          showToast("Linha padrão atualizada.", "success");
          btnCarregar.click();
        };
      });
    } catch (e) {
      linhasStatus.innerText = "Erro: " + e.message;
    }
  });
}

async function buscarResumosColaborador(lineId) {
  const lista = document.getElementById("listaResumos");
  lista.innerHTML = "Conectando à API GoTo na porta 5175...";
  try {
    const resp = await fetch(`http://localhost:5175/api/goto/resumos-colaborador/${lineId}`);
    const data = await resp.json();
    if (data.ok && data.chamadas.length > 0) {
      lista.innerHTML = data.chamadas.map(c => `
                <div class="card-resumo">
                    <p><strong>Data:</strong> ${c.data}</p>
                    <p>${c.resumo}</p>
                </div>
            `).join('');
    } else {
      lista.innerHTML = `<span style="color:orange">${data.error || 'Sem dados.'}</span>`;
    }
  } catch (err) {
    lista.innerHTML = "Erro de CORS ou Servidor Offline. Verifique o terminal do Node.";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const btnResumo = document.getElementById("btnUltimoResumo");

  // Puxa da memória o último cliente
  const ultimoCnpj = localStorage.getItem("ultimo_cnpj_ligacao");
  const ultimoNome = localStorage.getItem("ultimo_nome_ligacao");

  // Se tiver alguém salvo, acorda o botão!
  if (btnResumo && ultimoCnpj && ultimoNome) {
    btnResumo.style.display = "inline-block";
    btnResumo.textContent = `✨ Histórico: ${ultimoNome}`;
    btnResumo.onclick = () => window.buscarHistoricoPorCNPJ(ultimoCnpj, ultimoNome);
  }
});

// INICIALIZAÇÃO
document.addEventListener("DOMContentLoaded", () => {
  refreshTable();
  if (nameInput) nameInput.focus();
  searchInput.addEventListener("input", refreshTable);
});