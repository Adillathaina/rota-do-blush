// Abertura do app instalado: o logo aparece no centro e "voa" para o cabeçalho.
// Só roda no app instalado, uma vez por sessão e se a cliente não pediu menos movimento.
const abertura = document.getElementById("abertura");
const instalado = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function jaViu() {
  try {
    return sessionStorage.getItem("abertura") === "vista";
  } catch (erro) {
    return true; // sem sessionStorage, melhor não mostrar a cada página
  }
}

if (abertura && instalado && !reduzirMovimento && !jaViu()) {
  try { sessionStorage.setItem("abertura", "vista"); } catch (erro) {}
  abertura.hidden = false;
  document.documentElement.classList.add("abrindo");

  document.addEventListener("DOMContentLoaded", () => {
    const logo = abertura.querySelector(".abertura__logo");
    const alvo = document.querySelector(".topo__logo");

    // 1 segundo de logo no centro, depois ele voa até o logo do cabeçalho
    setTimeout(() => {
      const de = logo.getBoundingClientRect();
      const para = alvo.getBoundingClientRect();
      logo.style.setProperty("--dx", (para.left + para.width / 2) - (de.left + de.width / 2) + "px");
      logo.style.setProperty("--dy", (para.top + para.height / 2) - (de.top + de.height / 2) + "px");
      logo.style.setProperty("--escala", para.width / de.width);
      abertura.classList.add("abertura--voando");
    }, 1000);

    // quando o logo chega, a tela inicial "sobe" e a abertura sai da frente
    setTimeout(() => {
      document.documentElement.classList.replace("abrindo", "chegou");
      abertura.hidden = true;
    }, 1750);
  });
}
