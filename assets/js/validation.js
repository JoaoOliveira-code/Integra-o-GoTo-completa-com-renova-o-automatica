/* validation.js — validações e utilitários de formatação */
function onlyDigits(s = "") {
  return String(s || "").replace(/\D+/g, "");
}

/** Valida CNPJ de acordo com os dígitos verificadores */
function isValidCNPJ(cnpj) {
  const n = onlyDigits(cnpj);
  if (!n || n.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(n)) return false;
  const calcDV = (base) => {
    const nums = base.split("").map(Number);
    const weights =
      base.length === 12
        ? [5,4,3,2,9,8,7,6,5,4,3,2]
        : [6,5,4,3,2,9,8,7,6,5,4,3,2];
    const sum = nums.reduce((acc, digit, idx) => acc + digit * weights[idx], 0);
    const mod = sum % 11;
    return (mod < 2) ? 0 : 11 - mod;
  };
  const base12 = n.slice(0, 12);
  const dv1 = calcDV(base12);
  const dv2 = calcDV(base12 + dv1);
  return n === base12 + String(dv1) + String(dv2);
}

// Formata CNPJ em 00.000.000/0000-00 (parcial enquanto digita) 
function formatCNPJ(cnpj) {
  const n = onlyDigits(cnpj).slice(0, 14);
  if (n.length <= 2) return n;
  if (n.length <= 5) return `${n.slice(0,2)}.${n.slice(2)}`;
  if (n.length <= 8) return `${n.slice(0,2)}.${n.slice(2,5)}.${n.slice(5)}`;
  if (n.length <= 12) return `${n.slice(0,2)}.${n.slice(2,5)}.${n.slice(5,8)}/${n.slice(8)}`;
  return `${n.slice(0,2)}.${n.slice(2,5)}.${n.slice(5,8)}/${n.slice(8,12)}-${n.slice(12,14)}`;
}

// E-mail simples (frontend) 
function isValidEmail(email) {
  if (!email) return false;
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
  return re.test(String(email).trim());
}

// Telefone E.164: + e 8 a 15 dígitos 
function isValidE164(phone) {
  if (!phone) return false;
  return /^\+[1-9]\d{7,14}$/.test(String(phone).trim());
}

function normalizePhoneToE164BR(input) {
  const s = String(input || "").trim();
  if (s.startsWith("+")) {
    return isValidE164(s) ? s : "";
  }
  if (s.startsWith("00")) {
    const asE164 = "+" + s.slice(2).replace(/\s+/g, "");
    return isValidE164(asE164) ? asE164 : "";
  }
  let d = onlyDigits(s);
  if (!d) return "";
  d = d.replace(/^0+/, "");
  if (!d.startsWith("55")) {
    if (d.length === 10 || d.length === 11) {
      d = "55" + d;
    } else {
      return "";
    }
  }
  const e164 = "+" + d;
  return isValidE164(e164) ? e164 : "";
}

// Sanitiza nome (trim e colapsa espaços) 
function cleanName(name) {
  return String(name || "").replace(/\s+/g, " ").trim();
}

// Mensagens de validação do formulário 
function validateContactFields({ name, cnpj, phone, email }) {
  const errors = {};
  if (!cleanName(name)) errors.name = "Informe o nome.";
  if (!isValidCNPJ(cnpj)) errors.cnpj = "CNPJ inválido.";
  const normalizedPhone = normalizePhoneToE164BR(phone);
  if (!normalizedPhone) {
    errors.phone = "Telefone inválido. Use o padrão E.164.";
  } else if (!isValidE164(normalizedPhone)) {
    errors.phone = "Telefone inválido. Use o padrão E.164.";
  }
  if (!isValidEmail(email)) errors.email = "E-mail inválido.";
  return { errors, normalizedPhone };
}

// Expondo no escopo global (sem bundler)
window.Validation = {
  onlyDigits,
  isValidCNPJ,
  formatCNPJ,
  isValidEmail,
  isValidE164,
  normalizePhoneToE164BR,
  cleanName,
  validateContactFields,
};