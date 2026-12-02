// Sugestões de serviços enquanto a cliente digita na busca.
// Cada busca é uma consulta real ao banco pela API: GET /api/servicos?busca=texto
const MAXIMO_SUGESTOES = 5;

function formatarDuracao(minutos) {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (!horas) return `${resto}min`;
  return resto ? `${horas}h${String(resto).padStart(2, "0")}` : `${horas}h`;
}

// Deixa em negrito o pedaço do nome que a cliente digitou.
// Usa textContent (e não innerHTML) para o texto nunca virar código HTML.
function destacar(nome, texto) {
  const pedaco = document.createDocumentFragment();
  const inicio = nome.toLowerCase().indexOf(texto.toLowerCase());
  if (inicio < 0) {
    pedaco.append(nome);
    return pedaco;
  }
  const marca = document.createElement("mark");
  marca.textContent = nome.slice(inicio, inicio + texto.length);
  pedaco.append(nome.slice(0, inicio), marca, nome.slice(inicio + texto.length));
  return pedaco;
}

document.querySelectorAll(".busca").forEach((form) => {
  const campo = form.querySelector('input[name="q"]');
  const lista = form.querySelector(".sugestoes");
  if (!campo || !lista) return;

  let espera = null;      // timer da pausa na digitação
  let pedido = null;      // consulta em andamento (para cancelar a anterior)
  let ativa = -1;         // sugestão marcada pelas setas do teclado

  function opcoes() {
    return [...lista.querySelectorAll('[role="option"]')];
  }

  function marcar(indice) {
    const itens = opcoes();
    itens.forEach((item, i) => item.setAttribute("aria-selected", i === indice ? "true" : "false"));
    ativa = indice;
    if (indice >= 0) campo.setAttribute("aria-activedescendant", itens[indice].id);
    else campo.removeAttribute("aria-activedescendant");
  }

  function fechar() {
    lista.hidden = true;
    campo.setAttribute("aria-expanded", "false");
    marcar(-1);
  }

  function abrir() {
    lista.hidden = false;
    campo.setAttribute("aria-expanded", "true");
  }

  function criarOpcao(id, href, conteudo, classe) {
    const item = document.createElement("li");
    item.id = id;
    item.className = classe;
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", "false");
    const link = document.createElement("a");
    link.href = href;
    link.tabIndex = -1;
    link.append(...conteudo);
    item.append(link);
    return item;
  }

  function mostrar(servicos, texto) {
    lista.replaceChildren();
    if (!servicos.length) {
      const vazio = document.createElement("li");
      vazio.className = "sugestoes__vazio";
      vazio.textContent = `Nenhum serviço com “${texto}”.`;
      lista.append(vazio);
      abrir();
      return;
    }

    servicos.slice(0, MAXIMO_SUGESTOES).forEach((servico, i) => {
      const foto = document.createElement("img");
      foto.src = `/static/${servico.imagem}`;
      foto.alt = "";
      const nome = document.createElement("span");
      nome.className = "sugestao__nome";
      nome.append(destacar(servico.nome, texto));
      const info = document.createElement("span");
      info.className = "sugestao__info";
      info.textContent = `R$ ${Math.round(servico.preco)} · ${formatarDuracao(servico.duracao_minutos)}`;
      const textos = document.createElement("span");
      textos.className = "sugestao__textos";
      textos.append(nome, info);
      lista.append(criarOpcao(`sugestao-${i}`, `/servico/${servico.id}`, [foto, textos], "sugestao"));
    });

    const todos = `Ver todos os resultados para “${texto}”`;
    lista.append(criarOpcao("sugestao-todos", `/busca?q=${encodeURIComponent(texto)}`, [todos],
                            "sugestao sugestoes__todos"));
    abrir();
  }

  async function buscar(texto) {
    if (pedido) pedido.abort();
    pedido = new AbortController();
    try {
      const resposta = await fetch(`/api/servicos?busca=${encodeURIComponent(texto)}`,
                                   { signal: pedido.signal });
      if (!resposta.ok) return fechar();
      const servicos = await resposta.json();
      // Se a cliente continuou digitando, esta resposta já está velha
      if (texto === campo.value.trim()) mostrar(servicos, texto);
    } catch (erro) {
      if (erro.name !== "AbortError") fechar();
    }
  }

  campo.addEventListener("input", () => {
    clearTimeout(espera);
    const texto = campo.value.trim();
    if (texto.length < 2) {
      if (pedido) pedido.abort();
      return fechar();
    }
    espera = setTimeout(() => buscar(texto), 200);
  });

  campo.addEventListener("focus", () => {
    if (campo.value.trim().length >= 2 && lista.children.length) abrir();
  });

  campo.addEventListener("keydown", (evento) => {
    const itens = opcoes();
    if (lista.hidden || !itens.length) return;
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      marcar((ativa + 1) % itens.length);
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      marcar(ativa <= 0 ? itens.length - 1 : ativa - 1);
    } else if (evento.key === "Enter" && ativa >= 0) {
      evento.preventDefault();
      location.href = itens[ativa].querySelector("a").href;
    } else if (evento.key === "Escape") {
      fechar();
    }
  });

  // Tocar fora da busca fecha as sugestões
  document.addEventListener("click", (evento) => {
    if (!form.contains(evento.target)) fechar();
  });
});
