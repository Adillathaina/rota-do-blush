const dialogo = document.getElementById("dialogo-cancelar");
const resumo = document.getElementById("dialogo-resumo");
const erroDialogo = document.getElementById("dialogo-erro");
const botaoSim = document.getElementById("dialogo-confirmar");
const toast = document.getElementById("toast");
let idEscolhido = null;

function mostrarToast(texto) {
  toast.textContent = texto;
  toast.hidden = false;
  setTimeout(() => { toast.hidden = true; }, 3500);
}

document.querySelectorAll("[data-cancelar]").forEach((botao) => {
  botao.addEventListener("click", () => {
    idEscolhido = botao.dataset.cancelar;
    resumo.textContent = botao.dataset.resumo;
    erroDialogo.hidden = true;
    botaoSim.disabled = false;
    dialogo.showModal();
  });
});

document.getElementById("dialogo-voltar").addEventListener("click", () => dialogo.close());

botaoSim.addEventListener("click", async () => {
  botaoSim.disabled = true;
  try {
    const resposta = await fetch(`/api/agendamentos/${idEscolhido}`, { method: "DELETE" });
    if (resposta.status === 401) {
      location.href = "/login?proxima=/meus-agendamentos";
      return;
    }
    const dados = await resposta.json();
    if (!resposta.ok) {
      erroDialogo.textContent = dados.erro;
      erroDialogo.hidden = false;
      botaoSim.disabled = false;
      return;
    }
    dialogo.close();
    const cartao = document.getElementById(`agendamento-${idEscolhido}`);
    cartao.classList.add("saindo");
    cartao.addEventListener("transitionend", () => {
      cartao.remove();
      if (!document.querySelector("#proximos .resumo")) {
        document.getElementById("sem-proximos").hidden = false;
      }
    }, { once: true });
    mostrarToast(dados.mensagem);
  } catch {
    erroDialogo.textContent = "Sem resposta do servidor. Tente de novo.";
    erroDialogo.hidden = false;
    botaoSim.disabled = false;
  }
});
