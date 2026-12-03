import re
from functools import wraps

from flask import Blueprint, flash, g, jsonify, redirect, render_template, request, session, url_for

from models import Cliente, Endereco, db
from regras import ler_endereco

bp = Blueprint("auth", __name__)

EMAIL_VALIDO = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def cliente_logada():
    cliente_id = session.get("cliente_id")
    if cliente_id is None:
        return None
    cliente = g.get("cliente")
    if cliente is None or cliente.id != cliente_id:
        cliente = db.session.get(Cliente, cliente_id)
        g.cliente = cliente
    return cliente


def login_obrigatorio(funcao):
    @wraps(funcao)
    def protegida(*args, **kwargs):
        if cliente_logada() is None:
            if request.path.startswith("/api/"):
                return jsonify(erro="Faça login para continuar."), 401
            return redirect(url_for("auth.login", proxima=request.full_path.rstrip("?")))
        return funcao(*args, **kwargs)
    return protegida

def validar_dados(dados, cliente_id=None):
    nome = str(dados.get("nome") or "").strip()
    telefone = re.sub(r"\D", "", str(dados.get("telefone") or ""))
    email = str(dados.get("email") or "").strip().lower()

    erros = []
    if len(nome) < 3 or len(nome) > 100:
        erros.append("Informe seu nome (pelo menos 3 letras).")
    if len(telefone) not in (10, 11):
        erros.append("Informe o telefone com DDD.")
    if not EMAIL_VALIDO.match(email) or len(email) > 120:
        erros.append("Informe um email válido.")
    elif Cliente.query.filter(Cliente.email == email, Cliente.id != cliente_id).first():
        erros.append("Este email já está cadastrado.")
    return {"nome": nome, "telefone": telefone, "email": email}, erros


def destino_seguro(proxima):
    if proxima and proxima.startswith("/") and not proxima.startswith("//") and "\\" not in proxima:
        return proxima
    return url_for("paginas.home")

@bp.route("/cadastro", methods=["GET", "POST"])
def cadastro():
    proxima = request.args.get("proxima", "")
    if request.method == "GET":
        return render_template("cadastro.html", dados={}, proxima=proxima)

    dados = request.form
    pessoais, erros = validar_dados(dados)
    senha = dados.get("senha", "")
    endereco, erros_endereco = ler_endereco(dados)

    if len(senha) < 6:
        erros.append("A senha precisa ter pelo menos 6 caracteres.")
    if dados.get("aceite") != "sim":
        erros.append("Para criar a conta, aceite a Política de Privacidade.")
    erros += erros_endereco

    if erros:
        for erro in erros:
            flash(erro, "erro")
        return render_template("cadastro.html", dados=dados, proxima=proxima), 400

    cliente = Cliente(**pessoais)
    cliente.definir_senha(senha)
    cliente.enderecos.append(Endereco(**endereco))
    db.session.add(cliente)
    db.session.commit()

    session.clear()
    session["cliente_id"] = cliente.id
    flash("Conta criada! Bem-vinda à Rota do Blush.", "sucesso")
    # Conta nova sempre começa pela tela inicial (Tela 1), com as boas-vindas
    return redirect(url_for("paginas.home"))

@bp.route("/login", methods=["GET", "POST"])
def login():
    proxima = request.args.get("proxima", "")
    if request.method == "GET":
        return render_template("login.html", proxima=proxima)

    email = request.form.get("email", "").strip().lower()
    senha = request.form.get("senha", "")
    cliente = Cliente.query.filter_by(email=email).first()

    if cliente is None or not cliente.conferir_senha(senha):
        flash("Email ou senha incorretos.", "erro")
        return render_template("login.html", proxima=proxima, email=email), 401

    session.clear()
    session["cliente_id"] = cliente.id
    destino = destino_seguro(proxima)
    if destino == url_for("paginas.home"):
        # A Home mostra a saudação personalizada uma única vez (ver home() em paginas.py)
        session["boas_vindas"] = True
    return redirect(destino)


@bp.post("/logout")
def logout():
    session.clear()
    return redirect(url_for("auth.login"))

@bp.app_context_processor
def dados_da_cliente():
    return {"cliente": cliente_logada()}