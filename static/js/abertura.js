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

  const logo = abertura.querySelector(".abertura__logo");

  // tira a abertura da frente e deixa a tela inicial subir
  function encerrar() {
    document.documentElement.classList.replace("abrindo", "chegou");
    abertura.hidden = true;
  }

  // calcula quanto o logo anda e encolhe para cair em cima do logo do cabeçalho
  function voar() {
    const alvo = document.querySelector(".topo__logo");
    if (!alvo) {
      encerrar();
      return;
    }
    const de = logo.getBoundingClientRect();
    const para = alvo.getBoundingClientRect();
    logo.style.setProperty("--dx", (para.left + para.width / 2) - (de.left + de.width / 2) + "px");
    logo.style.setProperty("--dy", (para.top + para.height / 2) - (de.top + de.height / 2) + "px");
    logo.style.setProperty("--escala", para.width / de.width);
    abertura.classList.add("abertura--voando");
  }

  // Só começa quando a imagem do logo já está pronta para aparecer.
  // Se demorar mais de 1 s (internet lenta), pula a abertura e mostra a página.
  const imagemPronta = logo.decode ? logo.decode() : Promise.resolve();
  const limite = new Promise((resolver) => setTimeout(() => resolver("demorou"), 1000));

  Promise.race([imagemPronta.then(() => "pronta"), limite])
    .catch(() => "erro")
    .then((resultado) => {
      if (resultado !== "pronta") {
        encerrar();
        return;
      }
      abertura.classList.add("abertura--pronta");
      setTimeout(voar, 450);      // logo parado no centro por um instante
      setTimeout(encerrar, 1200); // 450 ms + 700 ms de voo + folga
    });
}
