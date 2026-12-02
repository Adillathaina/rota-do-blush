// Máscara do telefone: (63) 99999-0000
// Aceita só números e no máximo 11 (DDD + 9 dígitos). Usada no Cadastro e no Perfil.
function formatarTelefone(valor) {
  const d = valor.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  const meio = d.length === 11 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, meio)}-${d.slice(meio)}`;
}

document.querySelectorAll('input[type="tel"]').forEach((campo) => {
  campo.value = formatarTelefone(campo.value);
  campo.addEventListener("input", () => {
    campo.value = formatarTelefone(campo.value);
  });
});
