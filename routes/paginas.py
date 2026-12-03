from datetime import datetime, timedelta
from urllib.parse import quote

from flask import Blueprint, abort, redirect, render_template, request, session, url_for, send_from_directory

from models import Agendamento, Categoria, Servico, db
from regras import DIAS_DE_ANTECEDENCIA, agora, endereco_principal
from routes.auth import cliente_logada, login_obrigatorio
from routes.servicos import buscar, media_avaliacoes

bp = Blueprint("paginas", __name__)


@bp.get("/")
def home():
    categorias = Categoria.query.order_by(Categoria.id).all()
    cliente = cliente_logada()
    proximo = None
    if cliente:
        momento = agora()
        futuros = (Agendamento.query
                   .filter(Agendamento.cliente_id == cliente.id, Agendamento.data >= momento.date())
                   .order_by(Agendamento.data, Agendamento.horario).all())
        proximo = next((ag for ag in futuros if datetime.combine(ag.data, ag.horario) > momento), None)
    # pop: lê e apaga, para a animação rodar só logo depois do login
    boas_vindas = session.pop("boas_vindas", False) and cliente is not None
    return render_template("home.html", categorias=categorias, aba="inicio",
                           proximo=proximo, boas_vindas=boas_vindas)


@bp.get("/categoria/<int:categoria_id>")
def listagem(categoria_id):
    categoria = db.get_or_404(Categoria, categoria_id)
    return render_template("listagem.html", titulo=categoria.nome,
                           servicos=categoria.servicos, aba="inicio")

@bp.get("/busca")
def busca():
    texto = request.args.get("q", "").strip()[:60]
    if not texto:
        return redirect(url_for("paginas.home"))
    return render_template("listagem.html", titulo=f"Resultados para “{texto}”",
                           servicos=buscar(texto), busca=texto, aba="inicio")


@bp.get("/servico/<int:servico_id>")
def detalhes(servico_id):
    servico = db.get_or_404(Servico, servico_id)
    media, total = media_avaliacoes(servico.id)
    return render_template("detalhes.html", servico=servico, media=media, total=total)

@bp.get("/agendar/<int:servico_id>")
def agendamento(servico_id):
    servico = db.get_or_404(Servico, servico_id)
    cliente = cliente_logada()
    endereco = endereco_principal(cliente.id) if cliente else None
    hoje = agora().date()
    limite = hoje + timedelta(days=DIAS_DE_ANTECEDENCIA)
    return render_template("agendamento.html", servico=servico, endereco=endereco,
                           hoje=hoje.isoformat(), limite=limite.isoformat())


@bp.get("/remarcar/<int:agendamento_id>")
@login_obrigatorio
def remarcar(agendamento_id):
    ag = Agendamento.query.filter_by(id=agendamento_id, cliente_id=cliente_logada().id).first()
    if ag is None or datetime.combine(ag.data, ag.horario) <= agora():
        abort(404)
    hoje = agora().date()
    limite = hoje + timedelta(days=DIAS_DE_ANTECEDENCIA)
    return render_template("agendamento.html", servico=ag.servico, endereco=ag.endereco,
                           hoje=hoje.isoformat(), limite=limite.isoformat(), remarcar=ag)


@bp.app_template_filter("duracao")
def formatar_duracao(minutos):
    horas, resto = divmod(minutos, 60)
    if horas == 0:
        return f"{resto}min"
    if resto == 0:
        return f"{horas}h"
    return f"{horas}h{resto:02d}"


CNPJ_EMPRESA = "00.000.000/0001-00"  # fictício e inválido de propósito
DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]
MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
         "agosto", "setembro", "outubro", "novembro", "dezembro"]


@bp.app_template_filter("telefone")
def formatar_telefone(numero):
    if len(numero) == 11:
        return f"({numero[:2]}) {numero[2:7]}-{numero[7:]}"
    if len(numero) == 10:
        return f"({numero[:2]}) {numero[2:6]}-{numero[6:]}"
    return numero


@bp.app_template_filter("data_extenso")
def data_extenso(dia):
    return f"{DIAS[dia.weekday()]}, {dia.day} de {MESES[dia.month - 1]}"


@bp.get("/confirmacao/<int:agendamento_id>")
@login_obrigatorio
def confirmacao(agendamento_id):
    cliente = cliente_logada()
    ag = Agendamento.query.filter_by(id=agendamento_id, cliente_id=cliente.id).first()
    if ag is None:
        abort(404)
    end = ag.endereco
    local = f"{end.rua}, {end.numero} · {end.bairro}, {end.cidade}"
    busca = quote(f"{end.rua}, {end.numero}, {end.bairro}, {end.cidade} - TO, {end.cep or ''}")
    link_mapa = "https://www.google.com/maps/search/?api=1&query=" + busca
    mapa = "https://www.google.com/maps?q=" + busca
    situacao = "remarcada" if ag.status == "remarcado" else "confirmada"
    texto = (f"Rota do Blush: {ag.servico.nome} {situacao}!\n"
             f"{data_extenso(ag.data)}, às {ag.horario:%H:%M}\n{local}\n{link_mapa}")
    if ag.forma_pagamento == "Pix":
        texto += f"\n\nPagamento por Pix: R$ {ag.servico.preco:.2f}".replace(".", ",")
        texto += f"\nChave Pix (CNPJ): {CNPJ_EMPRESA} (demonstração, não pagar)"
    whatsapp = f"https://wa.me/55{cliente.telefone}?text={quote(texto)}"
    return render_template("confirmacao.html", ag=ag, local=local, whatsapp=whatsapp, mapa=mapa,
                           pagamento="Pix" if ag.forma_pagamento == "Pix" else "Cartão",
                           remarcado=request.args.get("remarcado") == "1")

@bp.get("/privacidade")
def privacidade():
    return render_template("privacidade.html")
@bp.get("/perfil")
@login_obrigatorio
def perfil():
    endereco = endereco_principal(cliente_logada().id)
    return render_template("perfil.html", endereco=endereco, aba="perfil")


@bp.get("/meus-agendamentos")
@login_obrigatorio
def meus_agendamentos():
    lista = (Agendamento.query.filter_by(cliente_id=cliente_logada().id)
             .order_by(Agendamento.data, Agendamento.horario).all())
    momento = agora()
    proximos = [ag for ag in lista if datetime.combine(ag.data, ag.horario) > momento]
    anteriores = [ag for ag in reversed(lista) if ag not in proximos]
    return render_template("meus_agendamentos.html", aba="agendamentos",
                           proximos=proximos, anteriores=anteriores)

@bp.get("/offline")
def offline():
    return render_template("offline.html")


@bp.get("/manifest.json")
def manifest():
    return send_from_directory("static", "manifest.json",
                               mimetype="application/manifest+json")


@bp.get("/service-worker.js")
def service_worker():
    resposta = send_from_directory("static/js", "service-worker.js",
                                   mimetype="application/javascript")
    resposta.headers["Cache-Control"] = "no-cache"
    return resposta


@bp.get("/saude")
def saude():
    # Rota leve para o "despertador" (cron-job.org) manter o Render acordado.
    # Não consulta o banco, para o Neon não gastar horas à toa.
    return "ok", 200, {"Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store"}
