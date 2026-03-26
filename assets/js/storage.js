// assets/js/storage.js
(function () {
  const STORAGE_KEY = "contacts_v1";
  function readAll() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    } catch (e) {
      try {
        const backupKey = `${STORAGE_KEY}_backup_${Date.now()}`;
        localStorage.setItem(backupKey, localStorage.getItem(STORAGE_KEY) || "");
      } catch {}
      return [];
    }
  }

  //Sobrescreve a lista completa. 
  function writeAll(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list || []));
  }

  //Gera um ID único.
  function generateId() {
    if (crypto && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return "id-" + Math.random().toString(36).slice(2) + "-" + Date.now();
  }

  //Adiciona um contato. Espera objeto já validado/normalizado.
  function addContact(contact) {
    const list = readAll();
    const now = new Date().toISOString();
    const newItem = {
      ...contact,
      id: generateId(),
      createdAt: now,
      updatedAt: now
    };
    list.push(newItem);
    writeAll(list);
    return newItem;
  }

  // Atualiza um contato pelo id. Retorna o contato atualizado ou null. 
  function updateContact(id, updates) {
    const list = readAll();
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    const updated = {
      ...list[idx],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    list[idx] = updated;
    writeAll(list);
    return updated;
  }

  // Exclui um contato pelo id. Retorna true se removeu. 
  function deleteContact(id) {
    const list = readAll();
    const next = list.filter((c) => c.id !== id);
    writeAll(next);
    return next.length !== list.length;
  }

  // Obtém um contato pelo id. 
  function getContact(id) {
    return readAll().find((c) => c.id === id) || null;
  }

  /**
   * /Busca duplicidade por e-mail OU telefone (case-insensitive para e-mail).
   * @param {string} email
   * @param {string} phone  
   * @param {string|null} excludeId 
   */

  function findByEmailOrPhone(email, phone, excludeId = null) {
    const e = String(email || "").trim().toLowerCase();
    const p = String(phone || "").trim();
    return readAll().find((c) => {
      const sameEmail = String(c.email || "").toLowerCase() === e;
      const samePhone = String(c.phone || "") === p;
      const isDup = sameEmail || samePhone;
      return isDup && (!excludeId || c.id !== excludeId);
    }) || null;
  }

  // (Opcional) Limpa tudo — útil em testes 
  function clearAll() {
    localStorage.removeItem(STORAGE_KEY);
  }

  // Exposição pública
  window.StorageAPI = {
    readAll,
    writeAll,
    addContact,
    updateContact,
    deleteContact,
    getContact,
    findByEmailOrPhone,
    clearAll
  };
})();