// Saudação personalizada logo depois do login (opção 5 das animações).
// O HTML já vem com o texto final. O JavaScript só "digita" o título de novo
// para chamar a atenção: se ele falhar, a cliente ainda vê a saudação.
const titulo = document.querySelector(".titulo--digitando");
const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (titulo && !reduzirMovimento) {
  const texto = titulo.textContent.trim();
  titulo.setAttribute("aria-label", texto); // leitor de tela lê a frase inteira

  const digitado = document.createElement("span");
  const cursor = document.createElement("span");
  const resto = document.createElement("span"); // invisível, segura o espaço e evita pulo
  cursor.className = "titulo__cursor";
  resto.className = "titulo__resto";
  [digitado, cursor, resto].forEach((parte) => parte.setAttribute("aria-hidden", "true"));
  titulo.replaceChildren(digitado, cursor, resto);

  let letras = 0;
  function digitar() {
    digitado.textContent = texto.slice(0, letras);
    resto.textContent = texto.slice(letras);
    if (letras < texto.length) {
      letras++;
      setTimeout(digitar, 45);
    } else {
      setTimeout(() => cursor.remove(), 600);
    }
  }
  setTimeout(digitar, 300);
}
