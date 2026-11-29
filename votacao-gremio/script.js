
// 1. CONFIGURACAO DO SUPABASE
// A URL deve ser a URL principal do projeto, sem /rest/v1/ ou /auth/v1/.
const SUPABASE_URL_ORIGINAL = "https://zvdbblwdewrpzgzbnoqj.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_b8uo85CTHyodin3A5YWwlg_FGrQsH6g";

// Normaliza a URL para evitar caminhos duplicados ou barras extras.
const SUPABASE_URL = SUPABASE_URL_ORIGINAL
  .trim()
  .replace(/\/(rest\/v1|auth\/v1)\/?$/i, "")
  .replace(/\/+$/, "");

if (!window.supabase || typeof window.supabase.createClient !== "function") {
  alert("A biblioteca do Supabase não foi carregada. Confira a conexão e a linha supabase-js no index.html.");
  throw new Error("Supabase JS não carregado.");
}

try {
  new URL(SUPABASE_URL);
} catch (erro) {
  alert("A URL do Supabase está inválida. Use somente https://SEU-PROJETO.supabase.co");
  throw erro;
}

const banco = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

// 2. IDENTIFICACAO DO DISPOSITIVO
function obterDeviceId() {
  let id = localStorage.getItem("urna_device_id");

  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("urna_device_id", id);
  }

  return id;
}

const deviceId = obterDeviceId();

let tokenSessao = localStorage.getItem("urna_session_token");
let raAtual = "";
let digitos = "";
let escolhaAtual = null;
let enviando = false;

// 3. ELEMENTOS HTML
const $ = id => document.getElementById(id);

const emailAdmin = $("emailAdmin");
const senhaAdmin = $("senhaAdmin");
const btnLogin = $("btnLogin");
const btnLogout = $("btnLogout");

const mensagemAdmin = $("mensagemAdmin");
const controlesAdmin = $("controlesAdmin");
const estadoAdmin = $("estadoAdmin");

const btnIniciarUrna = $("btnIniciarUrna");
const btnEncerrar = $("btnEncerrar");

const abaVotacao = $("abaVotacao");
const abaResultados = $("abaResultados");
const telaVotacao = $("telaVotacao");
const telaResultados = $("telaResultados");

const urnaBloqueada = $("urnaBloqueada");
const urnaAtiva = $("urnaAtiva");
const telaIdentificacao = $("telaIdentificacao");
const telaUrna = $("telaUrna");
const telaFinal = $("telaFinal");

const campoRA = $("campoRA");
const btnIniciarVoto = $("btnIniciarVoto");
const mensagemIdentificacao = $("mensagemIdentificacao");

const numeroDigitado = $("numeroDigitado");
const nomeChapa = $("nomeChapa");
const detalhesChapa = $("detalhesChapa");
const mensagemVoto = $("mensagemVoto");

const btnBranco = $("btnBranco");
const btnCorrige = $("btnCorrige");
const btnConfirma = $("btnConfirma");
const btnProximo = $("btnProximo");
const btnOutroEleitor = $("btnOutroEleitor");

const listaChapasPublicas = $("listaChapasPublicas");
const btnConsultarResultados = $("btnConsultarResultados");

const mensagemResultados = $("mensagemResultados");
const painelResultados = $("painelResultados");
const totalVotos = $("totalVotos");
const totalBrancos = $("totalBrancos");
const listaResultados = $("listaResultados");

// 4. MENSAGENS E ABAS
function mensagem(el, texto, tipo = "") {
  el.textContent = texto;

  el.style.color =
    tipo === "erro" ? "#b42318" :
    tipo === "sucesso" ? "#217346" : "";
}

function abrirAba(nome) {
  const votacao = nome === "votacao";

  telaVotacao.hidden = !votacao;
  telaResultados.hidden = votacao;

  abaVotacao.classList.toggle("ativa", votacao);
  abaResultados.classList.toggle("ativa", !votacao);
}

abaVotacao.addEventListener("click", () => abrirAba("votacao"));
abaResultados.addEventListener("click", () => abrirAba("resultados"));

// 5. LOGIN ADMINISTRATIVO
btnLogin.addEventListener("click", entrarAdmin);

async function entrarAdmin() {
  mensagem(mensagemAdmin, "");

  const email = emailAdmin.value.trim();
  const senha = senhaAdmin.value;

  if (!email || !senha) {
    mensagem(mensagemAdmin, "Informe o e-mail e a senha.", "erro");
    return;
  }

  btnLogin.disabled = true;

  try {
    const { error } = await banco.auth.signInWithPassword({
      email,
      password: senha
    });

    if (error) throw error;

    senhaAdmin.value = "";

    await atualizarAutenticacao();

    mensagem(mensagemAdmin, "Administrador autenticado.", "sucesso");

  } catch (e) {
    console.error("Erro no login administrativo:", e);

    mensagem(
      mensagemAdmin,
      e.message || "Não foi possível entrar. Confira a URL, a chave pública e os dados de acesso.",
      "erro"
    );

  } finally {
    btnLogin.disabled = false;
  }
}

btnLogout.addEventListener("click", async () => {
  await banco.auth.signOut();

  tokenSessao = null;
  localStorage.removeItem("urna_session_token");

  atualizarUrna(false);

  await atualizarAutenticacao();

  mensagem(mensagemAdmin, "Sessão administrativa encerrada.");
});

async function atualizarAutenticacao() {
  const { data } = await banco.auth.getSession();

  const autenticado = Boolean(data.session);

  btnLogin.hidden = autenticado;
  btnLogout.hidden = !autenticado;

  emailAdmin.disabled = autenticado;
  senhaAdmin.disabled = autenticado;

  controlesAdmin.hidden = !autenticado;

  if (!autenticado) {
    estadoAdmin.textContent = "Administrador não autenticado.";
    atualizarUrna(false);
    return;
  }

  estadoAdmin.textContent = "Administrador autenticado. Verificando urna...";

  await verificarSessaoSalva();
}

banco.auth.onAuthStateChange(() => {
  setTimeout(() => atualizarAutenticacao(), 0);
});

// 6. SESSAO UNICA DA URNA
btnIniciarUrna.addEventListener("click", iniciarUrna);

async function iniciarUrna() {
  btnIniciarUrna.disabled = true;

  try {
    const { data, error } = await banco.rpc(
      "abrir_sessao_urna",
      { p_device_id: deviceId }
    );

    if (error) throw error;

    tokenSessao = data;

    localStorage.setItem("urna_session_token", tokenSessao);

    if (!(await validarSessao())) {
      throw new Error("Não foi possível validar a sessão da urna.");
    }

    atualizarUrna(true);

    mensagem(
      mensagemAdmin,
      "Urna autorizada neste perfil do navegador.",
      "sucesso"
    );

    estadoAdmin.textContent =
      "Sessão de urna ativa neste perfil do navegador.";

  } catch (e) {
    mensagem(mensagemAdmin, e.message, "erro");

  } finally {
    btnIniciarUrna.disabled = false;
  }
}

async function validarSessao() {
  if (!tokenSessao) return false;

  const { data, error } = await banco.rpc(
    "validar_sessao_urna",
    {
      p_device_id: deviceId,
      p_session_token: tokenSessao
    }
  );

  if (error) {
    console.error(error);
    return false;
  }

  return data === true;
}

async function verificarSessaoSalva() {
  const valida = await validarSessao();

  atualizarUrna(valida);

  if (!valida) {
    tokenSessao = null;
    localStorage.removeItem("urna_session_token");
  }
}

function atualizarUrna(ativa) {
  urnaBloqueada.hidden = ativa;
  urnaAtiva.hidden = !ativa;

  if (!ativa) {
    telaIdentificacao.hidden = false;
    telaUrna.hidden = true;
    telaFinal.hidden = true;
  }
}

// 7. ENCERRAMENTO DA ELEICAO
btnEncerrar.addEventListener("click", encerrarVotacao);

async function encerrarVotacao() {
  if (!tokenSessao) {
    mensagem(
      mensagemAdmin,
      "Não existe sessão ativa neste navegador.",
      "erro"
    );
    return;
  }

  if (!confirm(
    "Deseja realmente encerrar a eleição? Novos votos serão bloqueados e a apuração será liberada."
  )) return;

  btnEncerrar.disabled = true;

  try {
    const { error } = await banco.rpc(
      "encerrar_votacao",
      {
        p_device_id: deviceId,
        p_session_token: tokenSessao
      }
    );

    if (error) throw error;

    tokenSessao = null;

    localStorage.removeItem("urna_session_token");

    atualizarUrna(false);

    mensagem(
      mensagemAdmin,
      "Eleição encerrada. A apuração está disponível.",
      "sucesso"
    );

    estadoAdmin.textContent = "Eleição encerrada.";

  } catch (e) {
    mensagem(mensagemAdmin, e.message, "erro");

  } finally {
    btnEncerrar.disabled = false;
  }
}

// 8. CHAPAS PUBLICAS
async function carregarChapasPublicas() {
  const { data, error } = await banco
    .from("chapas")
    .select("numero,nome,integrantes,propostas")
    .eq("ativa", true)
    .order("numero");

  listaChapasPublicas.replaceChildren();

  if (error) {
    console.error("Erro ao carregar chapas:", error);

    mensagem(
      listaChapasPublicas,
      "Não foi possível carregar as chapas. Verifique a tabela chapas e as permissões (RLS) no Supabase."
    );

    return;
  }

  if (!data.length) {
    mensagem(
      listaChapasPublicas,
      "Nenhuma chapa cadastrada até o momento."
    );
    return;
  }

  data.forEach(chapa => {
    const item = document.createElement("article");
    item.className = "resultado-item";

    const titulo = document.createElement("h3");
    titulo.textContent = `Chapa ${chapa.numero} — ${chapa.nome}`;

    const integrantes = document.createElement("p");
    integrantes.textContent =
      `Integrantes: ${chapa.integrantes || "Não informado"}`;

    const propostas = document.createElement("p");
    propostas.textContent =
      `Propostas: ${chapa.propostas || "Não informadas"}`;

    item.append(titulo, integrantes, propostas);

    listaChapasPublicas.appendChild(item);
  });
}

// 9. IDENTIFICACAO DO ELEITOR
btnIniciarVoto.addEventListener("click", iniciarVoto);

function iniciarVoto() {
  const ra = campoRA.value.trim();

  if (!ra) {
    mensagem(
      mensagemIdentificacao,
      "Informe o RA do eleitor.",
      "erro"
    );
    return;
  }

  raAtual = ra;

  telaIdentificacao.hidden = true;
  telaUrna.hidden = false;
  telaFinal.hidden = true;

  btnOutroEleitor.hidden = true;

  limparEscolha();
}

// 10. TECLADO E ESCOLHA DA CHAPA
document.querySelectorAll("[data-numero]").forEach(botao => {
  botao.addEventListener("click", () => {
    adicionarDigito(botao.dataset.numero);
  });
});

function adicionarDigito(numero) {
  if (enviando || telaUrna.hidden) return;

  if (escolhaAtual === "branco") {
    limparEscolha();
  }

  if (digitos.length >= 2) return;

  digitos += numero;

  numeroDigitado.textContent = digitos.padEnd(2, "_");

  escolhaAtual = null;

  nomeChapa.textContent = "Consultando chapa...";
  detalhesChapa.textContent = "";

  if (digitos.length === 2) {
    consultarChapa();
  }
}

async function consultarChapa() {
  const { data, error } = await banco
    .from("chapas")
    .select("numero,nome,integrantes,propostas")
    .eq("numero", Number(digitos))
    .eq("ativa", true)
    .maybeSingle();

  if (error || !data) {
    escolhaAtual = null;

    nomeChapa.textContent = "Chapa não encontrada";

    mensagem(
      mensagemVoto,
      "Verifique o número e tente novamente.",
      "erro"
    );

    return;
  }

  escolhaAtual = data.numero;

  nomeChapa.textContent = data.nome;

  detalhesChapa.textContent =
    `Integrantes: ${data.integrantes || "Não informado"}\n` +
    `Propostas: ${data.propostas || "Não informadas"}`;

  mensagem(
    mensagemVoto,
    "Confira os dados e pressione CONFIRMA.",
    "sucesso"
  );
}

function limparEscolha() {
  digitos = "";
  escolhaAtual = null;

  numeroDigitado.textContent = "__";
  nomeChapa.textContent = "Aguardando escolha";
  detalhesChapa.textContent = "";

  mensagem(mensagemVoto, "");
}

btnBranco.addEventListener("click", () => {
  if (enviando) return;

  digitos = "";
  escolhaAtual = "branco";

  numeroDigitado.textContent = "__";
  nomeChapa.textContent = "VOTO EM BRANCO";
  detalhesChapa.textContent = "";

  mensagem(
    mensagemVoto,
    "Voto em branco selecionado. Pressione CONFIRMA.",
    "sucesso"
  );
});

btnCorrige.addEventListener("click", () => {
  if (!enviando) limparEscolha();
});

// 11. CONFIRMACAO DO VOTO
btnConfirma.addEventListener("click", confirmarVoto);

async function confirmarVoto() {
  if (enviando) return;

  if (escolhaAtual === null) {
    mensagem(
      mensagemVoto,
      "Escolha uma chapa válida ou vote em branco.",
      "erro"
    );
    return;
  }

  const numeroChapa =
    escolhaAtual === "branco" ? null : Number(escolhaAtual);

  enviando = true;
  btnConfirma.disabled = true;

  try {
    if (!(await validarSessao())) {
      atualizarUrna(false);

      throw new Error(
        "A sessão da urna não está mais autorizada."
      );
    }

    const { error } = await banco.rpc(
      "registrar_voto",
      {
        p_ra: raAtual,
        p_numero_chapa: numeroChapa,
        p_device_id: deviceId,
        p_session_token: tokenSessao
      }
    );

    if (error) throw error;

    emitirSom();

    telaUrna.hidden = true;
    telaFinal.hidden = false;

  } catch (e) {
    mensagem(
      mensagemVoto,
      e.message || "O voto não foi confirmado. Verifique o RA.",
      "erro"
    );

    btnOutroEleitor.hidden = false;

  } finally {
    enviando = false;
    btnConfirma.disabled = false;
  }
}

// 12. SOM DE CONFIRMACAO
function emitirSom() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;

    if (!Ctx) return;

    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.frequency.value = 880;
    gain.gain.value = 0.12;

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.22);

    osc.onended = () => ctx.close();

  } catch (e) {
    console.warn("Som indisponível", e);
  }
}

// 13. VOLTAR PARA IDENTIFICACAO
function voltarIdentificacao() {
  raAtual = "";
  campoRA.value = "";

  limparEscolha();

  mensagem(mensagemIdentificacao, "");
  mensagem(mensagemVoto, "");

  telaUrna.hidden = true;
  telaFinal.hidden = true;
  telaIdentificacao.hidden = false;

  btnOutroEleitor.hidden = true;

  campoRA.focus();
}

btnOutroEleitor.addEventListener("click", voltarIdentificacao);
btnProximo.addEventListener("click", voltarIdentificacao);

// 14. TECLADO FISICO
document.addEventListener("keydown", evento => {
  if (
    telaVotacao.hidden ||
    telaUrna.hidden ||
    document.activeElement === campoRA
  ) return;

  if (/^[0-9]$/.test(evento.key)) {
    adicionarDigito(evento.key);
  }

  if (evento.key === "Backspace") {
    limparEscolha();
  }

  if (evento.key === "Enter") {
    confirmarVoto();
  }
});

// 15. APURACAO DOS RESULTADOS
btnConsultarResultados.addEventListener("click", carregarResultados);

async function carregarResultados() {
  painelResultados.hidden = true;

  listaResultados.replaceChildren();

  mensagem(mensagemResultados, "Consultando resultados...");

  const { data, error } = await banco.rpc("consultar_resultados");

  if (error) {
    console.error("Erro na apuração:", error);

    mensagem(
      mensagemResultados,
      "A apuração ainda não está disponível. Consulte novamente após o encerramento.",
      "erro"
    );

    return;
  }

  totalVotos.textContent =
    Number(data.total_votos).toLocaleString("pt-BR");

  totalBrancos.textContent =
    Number(data.votos_brancos).toLocaleString("pt-BR");

  data.chapas.forEach(c => {
    criarResultado(
      `Chapa ${c.numero} — ${c.nome}`,
      Number(c.votos),
      Number(c.percentual)
    );
  });

  criarResultado(
    "Votos em branco",
    Number(data.votos_brancos),
    Number(data.percentual_brancos)
  );

  painelResultados.hidden = false;

  mensagem(
    mensagemResultados,
    "Apuração carregada.",
    "sucesso"
  );
}

function criarResultado(titulo, quantidade, percentual) {
  const item = document.createElement("article");
  item.className = "resultado-item";

  const nome = document.createElement("h4");
  nome.textContent = titulo;

  const texto = document.createElement("p");

  texto.textContent =
    `${quantidade.toLocaleString("pt-BR")} votos (` +
    `${percentual.toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}%)`;

  const fundo = document.createElement("div");
  fundo.className = "barra-fundo";

  const barra = document.createElement("div");
  barra.className = "barra-preenchida";

  barra.style.width =
    `${Math.max(0, Math.min(100, percentual))}%`;

  fundo.appendChild(barra);

  item.append(nome, texto, fundo);

  listaResultados.appendChild(item);
}

// 16. INICIALIZACAO DO SISTEMA
async function iniciarSistema() {
  if (
    SUPABASE_URL.includes("COLE_AQUI") ||
    SUPABASE_ANON_KEY.includes("COLE_AQUI")
  ) {
    mensagem(
      mensagemAdmin,
      "Configure a URL e a chave pública do Supabase no início de script.js."
    );

    mensagem(
      listaChapasPublicas,
      "Configure o Supabase para carregar as chapas."
    );

    return;
  }

  try {
    await carregarChapasPublicas();
    await atualizarAutenticacao();

  } catch (erro) {
    console.error("Erro ao iniciar o sistema:", erro);

    mensagem(
      mensagemAdmin,
      erro.message || "Erro ao conectar com o Supabase.",
      "erro"
    );
  }
}

iniciarSistema();
