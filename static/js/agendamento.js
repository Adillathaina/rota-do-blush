const tela = document.getElementById("agendamento");
const { hoje, limite } = tela.dataset;
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho",
               "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const remarcarId = tela.dataset.remarcar;
const escolha = {
  data: tela.dataset.data || null,
  horario: tela.dataset.horario || null,
  pagamento: tela.dataset.pagamento || null,
};
let [ano, mes] = (escolha.data || hoje).split("-").map(Number);

function textoData(dia) {
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function desenharCalendario() {
  const primeiroDia = new Date(ano, mes - 1, 1).getDay();
  const totalDias = new Date(ano, mes, 0).getDate();
  const semAnterior = textoData(1) <= hoje;
  const semProximo = textoData(totalDias) >= limite;

  let html = `<div class="cal__topo">
    <button type="button" data-mes="-1" aria-label="Mês anterior" ${semAnterior ? "disabled" : ""}>‹</button>
    <strong>${MESES[mes - 1]} de ${ano}</strong>
    <button type="button" data-mes="1" aria-label="Próximo mês" ${semProximo ? "disabled" : ""}>›</button>
  </div><div class="cal__grade">`;

  for (const letra of "DSTQQSS") html += `<span class="cal__semana">${letra}</span>`;
  html += "<span></span>".repeat(primeiroDia);

  for (let dia = 1; dia <= totalDias; dia++) {
    const data = textoData(dia);
    const bloqueado = data < hoje || data > limite;
    html += `<button type="button" class="cal__dia" data-data="${data}"
      aria-pressed="${data === escolha.data}" ${bloqueado ? "disabled" : ""}>${dia}</button>`;
  }
  document.getElementById("calendario").innerHTML = html + "</div>";
}

const areaHorarios = document.getElementById("horarios");

function avisoHorarios(texto) {
  areaHorarios.innerHTML = `<p class="subtitulo">${texto}</p>`;
}

async function carregarHorarios() {
  const data = escolha.data;
  avisoHorarios("Carregando horários…");
  try {
    const ignorar = remarcarId ? `&ignorar=${remarcarId}` : "";
    const resposta = await fetch(`/api/horarios?data=${data}${ignorar}`);
    if (!resposta.ok) throw new Error("Erro na API");
    const lista = await resposta.json();
    if (data !== escolha.data) return;

    const livre = lista.some((h) => h.horario === escolha.horario && h.disponivel);
    if (!livre) escolha.horario = null;
    atualizarBotao();

    areaHorarios.innerHTML = lista.map((h) =>
      `<button type="button" class="horario" data-horario="${h.horario}"
        aria-pressed="${h.horario === escolha.horario}" ${h.disponivel ? "" : "disabled"}>${h.horario}</button>`).join("");
    if (!lista.some((h) => h.disponivel)) {
      areaHorarios.insertAdjacentHTML("beforeend",
        '<p class="subtitulo">Nenhum horário livre neste dia. Escolha outra data.</p>');
    }
  } catch {
    if (data === escolha.data) avisoHorarios("Não foi possível carregar. Toque na data de novo.");
  }
}

areaHorarios.addEventListener("click", (evento) => {
  const botao = evento.target.closest(".horario");
  if (!botao) return;
  escolha.horario = botao.dataset.horario;
  atualizarBotao();
  areaHorarios.querySelectorAll(".horario").forEach((b) =>
    b.setAttribute("aria-pressed", b === botao));
});

document.getElementById("calendario").addEventListener("click", (evento) => {
  const botao = evento.target.closest("button");
  if (!botao) return;

  if (botao.dataset.mes) {
    mes += Number(botao.dataset.mes);
    if (mes === 0) { mes = 12; ano--; }
    if (mes === 13) { mes = 1; ano++; }
  } else {
    escolha.data = botao.dataset.data;
    escolha.horario = null;
    atualizarBotao();
    carregarHorarios();
  }
  desenharCalendario();
});

const confirmar = document.getElementById("confirmar");
const erro = document.getElementById("erro");
const textoBotao = confirmar ? confirmar.textContent : "";
let enviando = false;

function atualizarBotao() {
  if (!confirmar) return;
  const form = document.getElementById("form-endereco");
  const completo = escolha.data && escolha.horario && escolha.pagamento
    && tela.dataset.endereco && (!form || form.hidden);
  confirmar.disabled = enviando || !completo;
  erro.hidden = true;
}

function mostrarErro(texto) {
  erro.textContent = texto;
  erro.hidden = false;
}

document.querySelectorAll('input[name="pagamento"]').forEach((opcao) => {
  opcao.checked = opcao.value === escolha.pagamento;
  opcao.addEventListener("change", () => {
    escolha.pagamento = opcao.value;
    atualizarBotao();
  });
});

async function enviarAgendamento() {
  enviando = true;
  atualizarBotao();
  confirmar.textContent = remarcarId ? "Salvando…" : "Confirmando…";
  let mensagem = "";
  try {
    const resposta = await fetch(remarcarId ? `/api/agendamentos/${remarcarId}` : "/api/agendamentos", {
      method: remarcarId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        servico_id: Number(tela.dataset.servico),
        data: escolha.data,
        horario: escolha.horario,
        forma_pagamento: escolha.pagamento,
      }),
    });
    const dados = await resposta.json();
    if (resposta.ok) {
      location.href = `/confirmacao/${dados.id}${remarcarId ? "?remarcado=1" : ""}`;
      return;
    }
    if (resposta.status === 401) {
      location.href = `/login?proxima=${location.pathname}`;
      return;
    }
    mensagem = dados.erro;
    if (resposta.status === 409) {
      escolha.horario = null;
      carregarHorarios();
    }
  } catch {
    mensagem = "Sem resposta do servidor. Confira em Meus Agendamentos antes de tentar de novo.";
  }
  enviando = false;
  confirmar.textContent = textoBotao;
  atualizarBotao();
  mostrarErro(mensagem);
}

if (confirmar) confirmar.addEventListener("click", enviarAgendamento);

const formEndereco = document.getElementById("form-endereco");
if (formEndereco) {
  const erroEndereco = document.getElementById("erro-endereco");
  const salvar = formEndereco.querySelector('[type="submit"]');

  const abrirEndereco = (aberto) => {
    formEndereco.hidden = !aberto;
    document.querySelector(".endereco").hidden = aberto;
    erroEndereco.hidden = true;
    atualizarBotao();
  };

  document.getElementById("editar-endereco").addEventListener("click", () => abrirEndereco(true));
  document.getElementById("cancelar-endereco").addEventListener("click", () => {
    formEndereco.reset();
    campoCep.setCustomValidity("");
    mostrarStatus("Atendemos Araguaína e região (TO).");
    abrirEndereco(false);
  });

  formEndereco.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    salvar.disabled = true;
    erroEndereco.hidden = true;
    let mensagem = "";
    try {
      const resposta = await fetch("/api/perfil/endereco", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(formEndereco))),
      });
      if (resposta.status === 401) {
        location.href = `/login?proxima=${location.pathname}`;
        return;
      }
      const dados = await resposta.json();
      if (resposta.ok) {
        document.getElementById("endereco-texto").textContent = dados.texto;
        tela.dataset.endereco = "sim";
        formEndereco.querySelectorAll("input").forEach((c) => { c.defaultValue = c.value; });
        abrirEndereco(false);
      } else {
        mensagem = dados.erro;
      }
    } catch {
      mensagem = "Não foi possível salvar. Tente de novo.";
    }
    salvar.disabled = false;
    erroEndereco.textContent = mensagem;
    erroEndereco.hidden = !mensagem;
  });
}

desenharCalendario();
if (escolha.data) carregarHorarios();