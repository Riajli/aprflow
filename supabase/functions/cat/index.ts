// APRFlow · função de servidor "cat" (Supabase Edge Function)
//
// ?acao=enviar   formulário público (cat.aprflow.com.br): recebe os dados e o atestado,
//                guarda o arquivo no bucket privado, registra no banco e avisa por e-mail.
// ?acao=arquivo  painel do APRFlow (só administrador): link de 5 minutos para ver/baixar o atestado.
// ?acao=excluir  painel do APRFlow (só administrador): apaga a solicitação e os arquivos.
//
// Segredos (Edge Functions → Secrets):
//   RESEND_API_KEY      chave do serviço de e-mail Resend (sem ela, o aviso por e-mail não é enviado)
//   CAT_EMAIL_DESTINO   e-mail que recebe o aviso de nova solicitação
//   CAT_EMAIL_REMETENTE opcional. Padrão: "APRFlow CAT <onboarding@resend.dev>"
//   CAT_ORIGENS         opcional. Sites autorizados, separados por vírgula.
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem em toda Edge Function.
// Em Settings da função, deixe "Verify JWT" DESLIGADO (o formulário não tem login).

import { createClient } from "npm:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const BUCKET = "cat-atestados";
const PAINEL = "https://aprflow.com.br/cat.html";
const ORIGENS = (Deno.env.get("CAT_ORIGENS") ?? "https://cat.aprflow.com.br,https://aprflow.com.br,https://www.aprflow.com.br")
  .split(",").map((s) => s.trim()).filter(Boolean);

const MAX_ARQ = 4, MAX_TAM = 10 * 1024 * 1024, MAX_TOTAL = 25 * 1024 * 1024;
const TIPOS: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic", "image/heif": "heif", "application/pdf": "pdf",
};

class Erro extends Error {
  constructor(public code: string, msg: string, public status = 400) { super(msg); }
}

function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGENS.includes(o) ? o : ORIGENS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Vary": "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) {
    const known = /^[A-Z_]+$/.test(error.message);
    throw new Erro(known ? error.message : "ERRO", known ? (error.hint || error.message) : "Erro inesperado no servidor.",
      error.message === "LIMITE" ? 429 : error.message === "SESSAO_EXPIRADA" ? 401 : error.message === "SEM_PERMISSAO" ? 403 : 400);
  }
  return data as T;
}

async function sha256(t: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// Confere o conteúdo real do arquivo (não só a extensão)
function tipoReal(b: Uint8Array): string | null {
  const s = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && s(1, 3) === "PNG") return "image/png";
  if (s(0, 5) === "%PDF-") return "application/pdf";
  if (s(4, 4) === "ftyp" && /^(heic|heix|hevc|heim|heis|mif1|msf1)$/.test(s(8, 4))) return "image/heic";
  return null;
}

const br = (d?: string) => (d ? d.split("-").reverse().join("/") : "");
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// Aviso por e-mail: sem dados de saúde (sem CID, lesão ou atestado)
async function avisar(prot: string, id: string, d: Record<string, string>) {
  const key = Deno.env.get("RESEND_API_KEY"), para = Deno.env.get("CAT_EMAIL_DESTINO");
  if (!key || !para) return;
  const de = Deno.env.get("CAT_EMAIL_REMETENTE") || "APRFlow CAT <onboarding@resend.dev>";
  const obito = d.obito === "Sim";
  const link = `${PAINEL}#${id}`;
  const linhas: [string, string][] = [
    ["Protocolo", prot], ["Empresa", `${d.razao} (${d.cnpj})`], ["Data do acidente", br(d.dtac)],
    ["Enviado por", `${d.resp} · ${d.tel}`],
  ];
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#14201e;max-width:560px">
    <h2 style="color:#0d5c53;margin:0 0 12px">Nova solicitação de abertura de CAT</h2>
    ${obito ? '<p style="background:#fbe1de;color:#c2382c;padding:10px 12px;border-radius:6px;margin:0 0 12px"><b>Comunicação de óbito: a CAT deve ser emitida imediatamente.</b></p>'
            : '<p style="margin:0 0 12px">Prazo legal: até o 1º dia útil seguinte ao acidente.</p>'}
    <table style="border-collapse:collapse">${linhas.map(([a, b]) =>
      `<tr><td style="padding:4px 14px 4px 0;color:#566562">${a}</td><td style="padding:4px 0"><b>${esc(b)}</b></td></tr>`).join("")}</table>
    <p style="margin:18px 0"><a href="${link}" style="background:#0d5c53;color:#fff;padding:11px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Abrir no APRFlow</a></p>
    <p style="color:#566562;font-size:13px">Os dados completos e o atestado ficam apenas no painel CAT do APRFlow.</p></div>`;
  const text = `Nova solicitação de abertura de CAT\n${obito ? "COMUNICAÇÃO DE ÓBITO: emitir imediatamente.\n" : ""}\n` +
    linhas.map(([a, b]) => `${a}: ${b}`).join("\n") + `\n\nAbrir no APRFlow: ${link}`;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: de, to: para.split(",").map((s) => s.trim()), subject: `${obito ? "[ÓBITO] " : ""}Nova CAT · ${prot} · ${d.razao}`, html, text }),
    });
    if (!r.ok) console.error("E-mail não enviado:", r.status, await r.text());
  } catch (e) { console.error("E-mail não enviado:", e); }
}

async function enviar(req: Request) {
  let form: FormData;
  try { form = await req.formData(); } catch { throw new Erro("DADOS_INVALIDOS", "Envio incompleto. Tente de novo."); }
  let dados: Record<string, unknown>;
  try { dados = JSON.parse(String(form.get("dados") ?? "")); } catch { throw new Erro("DADOS_INVALIDOS", "Envio incompleto. Tente de novo."); }

  // Campo invisível preenchido: robô. Responde como se tivesse dado certo e não grava nada.
  if (String(dados.site ?? "").trim()) return { ok: true, protocolo: "CAT-" + new Date().getFullYear() + "-0000" };
  delete dados.site;

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "sem-ip";
  const ipHash = await sha256(ip + "|" + SB_KEY.slice(-16));
  await rpc("cat_checar_limite", { p_ip_hash: ipHash });

  const prob = await rpc<string[]>("cat_validar", { p_dados: dados });
  if (prob && prob.length) throw new Erro("DADOS_INVALIDOS", "Confira os campos: " + prob.join(", "));

  const files = form.getAll("arquivo").filter((f): f is File => f instanceof File);
  if (!files.length) throw new Erro("ANEXO_OBRIGATORIO", "Anexe o atestado médico.");
  if (files.length > MAX_ARQ) throw new Erro("ANEXO_INVALIDO", `Envie no máximo ${MAX_ARQ} arquivos.`);
  if (files.reduce((s, f) => s + f.size, 0) > MAX_TOTAL) throw new Erro("ANEXO_INVALIDO", "Os arquivos juntos passam de 25 MB.");

  const id = crypto.randomUUID();
  const ano = new Date().toLocaleString("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric" });
  const guardados: { path: string; nome: string; tipo: string; tamanho: number }[] = [];
  try {
    for (const [i, f] of files.entries()) {
      if (f.size > MAX_TAM) throw new Erro("ANEXO_INVALIDO", `O arquivo ${f.name} passa de 10 MB.`);
      const bytes = new Uint8Array(await f.arrayBuffer());
      const tipo = tipoReal(bytes);
      if (!tipo) throw new Erro("ANEXO_INVALIDO", `O arquivo ${f.name} não é foto (JPG, PNG, HEIC) nem PDF.`);
      const path = `${ano}/${id}/${i + 1}.${TIPOS[tipo]}`;
      const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: tipo, upsert: false });
      if (error) { console.error(error); throw new Erro("ERRO", "Não foi possível guardar o atestado. Tente de novo."); }
      guardados.push({ path, nome: String(f.name || `atestado-${i + 1}.${TIPOS[tipo]}`).slice(0, 120), tipo, tamanho: f.size });
    }
    const r = await rpc<{ id: string; protocolo: string }>("cat_registrar",
      { p_id: id, p_dados: dados, p_arquivos: guardados, p_ip_hash: ipHash });
    await avisar(r.protocolo, r.id, dados as Record<string, string>);
    return { ok: true, protocolo: r.protocolo };
  } catch (e) {
    if (guardados.length) await db.storage.from(BUCKET).remove(guardados.map((g) => g.path));
    throw e;
  }
}

async function arquivo(b: Record<string, unknown>) {
  const r = await rpc<{ arquivos: { path: string; nome: string }[] }>("cat_arquivos", { p_token: b.token, p_id: b.id });
  const a = r.arquivos[Number(b.idx)];
  if (!a) throw new Erro("CAT_NAO_ENCONTRADA", "Arquivo não encontrado.");
  const { data, error } = await db.storage.from(BUCKET)
    .createSignedUrl(a.path, 300, b.baixar ? { download: a.nome } : undefined);
  if (error || !data) throw new Erro("ERRO", "Não foi possível abrir o arquivo.");
  return { url: data.signedUrl };
}

async function excluir(b: Record<string, unknown>) {
  const r = await rpc<{ protocolo: string; arquivos: { path: string }[] }>("cat_excluir",
    { p_token: b.token, p_id: b.id, p_confirmacao: b.confirmacao });
  const paths = (r.arquivos || []).map((a) => a.path);
  let aviso = "";
  if (paths.length) {
    const { error } = await db.storage.from(BUCKET).remove(paths);
    if (error) { console.error(error); aviso = "O registro foi apagado, mas algum arquivo do atestado pode ter ficado no armazenamento."; }
  }
  return { ok: true, protocolo: r.protocolo, aviso };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return json(req, { code: "METODO", message: "Use POST." }, 405);
  try {
    const acao = new URL(req.url).searchParams.get("acao") ?? "enviar";
    if (acao === "enviar") return json(req, await enviar(req));
    const b = await req.json().catch(() => ({}));
    if (acao === "arquivo") return json(req, await arquivo(b));
    if (acao === "excluir") return json(req, await excluir(b));
    return json(req, { code: "ACAO", message: "Ação desconhecida." }, 400);
  } catch (e) {
    if (e instanceof Erro) return json(req, { code: e.code, message: e.message }, e.status);
    console.error(e);
    return json(req, { code: "ERRO", message: "Erro inesperado no servidor. Tente de novo." }, 500);
  }
});
