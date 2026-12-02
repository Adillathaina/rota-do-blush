const toast = document.getElementById("toast");

function mostrarToast(texto) {
  toast.textContent = texto;
  toast.hidden = false;
  setTimeout(() => { toast.hidden = true; }, 3500);
}

function mostrarErro(elemento, texto) {
  elemento.textContent = texto;
  elemento.hidden = !texto;
}

async function enviar(url, metodo, corpo) {
  const resposta = await fetch(url, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (resposta.status === 401) {
    location.href = "/login?proxima=/perfil";
    throw new Error("sem login");
  }
  return { ok: resposta.ok, dados: await resposta.json() };
}

// Máscara do telefone: (63) 99999-0000
const campoTelefone = document.getElementById("telefone");
campoTelefone.addEventListener("input", () => {
  const d = campoTelefone.value.replace(/\D/g, "").slice(0, 11);
  let texto = d;
  if (d.length > 2) texto = `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length > 6) {
    const meio = d.length === 11 ? 7 : 6;
    texto = `(${d.slice(0, 2)}) ${d.slice(2, meio)}-${d.slice(meio)}`;
  }
  campoTelefone.value = texto;
});

// Meus dados (PUT /api/perfil)
const formDados = document.getElementById("form-dados");
const erroDados = document.getElementById("erro-dados");
formDados.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const botao = formDados.querySelector('[type="submit"]');
  botao.disabled = true;
  mostrarErro(erroDados, "");
  try {
    const { ok, dados } = await enviar("/api/perfil", "PUT", Object.fromEntries(new FormData(formDados)));
    if (ok) {
      document.getElementById("perfil-nome").textContent = dados.nome;
      document.querySelector(".perfil__topo .subtitulo").textContent = dados.email;
      const partes = dados.nome.split(/\s+/);
      const ultima = partes.length > 1 ? partes[partes.length - 1][0] : "";
      document.querySelector(".avatar--grande").textContent = (partes[0][0] + ultima).toUpperCase();
      mostrarToast("Dados salvos!");
    } else {
      mostrarErro(erroDados, dados.erro);
    }
  } catch (e) {
    if (e.message !== "sem login") mostrarErro(erroDados, "Não foi possível salvar. Tente de novo.");
  }
  botao.disabled = false;
});

// Endereço (PUT /api/perfil/endereco)
const formEndereco = document.getElementById("form-endereco");
const erroEndereco = document.getElementById("erro-endereco");
const cartaoEndereco = document.querySelector(".endereco");

function abrirEndereco(aberto) {
  formEndereco.hidden = !aberto;
  cartaoEndereco.hidden = aberto;
  mostrarErro(erroEndereco, "");
}

document.getElementById("editar-endereco").addEventListener("click", () => abrirEndereco(true));
document.getElementById("cancelar-endereco").addEventListener("click", () => {
  formEndereco.reset();
  campoCep.setCustomValidity("");
  mostrarStatus("Atendemos Araguaína e região (TO).");
  abrirEndereco(false);
});

formEndereco.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const botao = formEndereco.querySelector('[type="submit"]');
  botao.disabled = true;
  try {
    const { ok, dados } = await enviar("/api/perfil/endereco", "PUT", Object.fromEntries(new FormData(formEndereco)));
    if (ok) {
      document.getElementById("endereco-texto").textContent = dados.texto;
      formEndereco.querySelectorAll("input").forEach((c) => { c.defaultValue = c.value; });
      abrirEndereco(false);
      mostrarToast("Endereço salvo!");
    } else {
      mostrarErro(erroEndereco, dados.erro);
    }
  } catch (e) {
    if (e.message !== "sem login") mostrarErro(erroEndereco, "Não foi possível salvar. Tente de novo.");
  }
  botao.disabled = false;
});

// Excluir conta (DELETE /api/perfil)
const dialogo = document.getElementById("dialogo-excluir");
const erroExcluir = document.getElementById("erro-excluir");
const botaoExcluir = document.getElementById("excluir-confirmar");

document.getElementById("excluir-conta").addEventListener("click", () => {
  mostrarErro(erroExcluir, "");
  botaoExcluir.disabled = false;
  dialogo.showModal();
});
document.getElementById("excluir-voltar").addEventListener("click", () => dialogo.close());

botaoExcluir.addEventListener("click", async () => {
  botaoExcluir.disabled = true;
  try {
    const { ok, dados } = await enviar("/api/perfil", "DELETE");
    if (ok) {
      location.href = "/";
      return;
    }
    mostrarErro(erroExcluir, dados.erro);
  } catch (e) {
    if (e.message !== "sem login") mostrarErro(erroExcluir, "Não foi possível excluir. Tente de novo.");
  }
  botaoExcluir.disabled = false;
});
