// Service worker do Rota do Blush: "rede primeiro".
// Com internet, tudo vem do servidor (sempre a versão nova).
// Sem internet, usa a cópia guardada; se não houver, mostra a página /offline.
const CACHE = "rota-do-blush-v1";
const ESSENCIAIS = [
  "/offline",
  "/static/css/estilo.css",
  "/static/img/logo.png",
  "/static/icons/icon-192.png",
];

// 1. Instalação: guarda o mínimo para a página offline funcionar
self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ESSENCIAIS)));
  self.skipWaiting();
});

// 2. Ativação: apaga caches de versões antigas
self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys().then((nomes) =>
      Promise.all(nomes.filter((nome) => nome !== CACHE).map((nome) => caches.delete(nome)))
    )
  );
  self.clients.claim();
});

// 3. Cada pedido do site passa por aqui
self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  // Só GET do próprio site (POST, PUT e DELETE vão direto para o servidor)
  if (pedido.method !== "GET" || new URL(pedido.url).origin !== location.origin) return;

  evento.respondWith(
    fetch(pedido)
      .then((resposta) => {
        // Guarda só arquivos de /static/: páginas com dados da cliente não ficam no aparelho (LGPD)
        if (resposta.ok && new URL(pedido.url).pathname.startsWith("/static/")) {
          const copia = resposta.clone();
          caches.open(CACHE).then((cache) => cache.put(pedido, copia));
        }
        return resposta;
      })
      .catch(() =>
        caches.match(pedido).then((guardada) =>
          guardada || (pedido.mode === "navigate" ? caches.match("/offline") : Response.error())
        )
      )
  );
});