from flask import Blueprint, flash, jsonify, request, session

from models import Agendamento, Endereco, db
from regras import endereco_principal, ler_endereco
from routes.auth import cliente_logada, login_obrigatorio, validar_dados

bp = Blueprint("perfil", __name__, url_prefix="/api/perfil")


def perfil_json(cliente):
    endereco = endereco_principal(cliente.id)
    return {
        "id": cliente.id,
        "nome": cliente.nome,
        "telefone": cliente.telefone,
        "email": cliente.email,
        "endereco": None if endereco is None else {
            "cep": endereco.cep, "rua": endereco.rua, "numero": endereco.numero,
            "bairro": endereco.bairro, "cidade": endereco.cidade,
        },
    }


@bp.get("")
@login_obrigatorio
def consultar():
    return jsonify(perfil_json(cliente_logada()))


@bp.put("")
@login_obrigatorio
def editar():
    cliente = cliente_logada()
    dados = request.get_json(silent=True)
    campos, erros = validar_dados(dados if isinstance(dados, dict) else {}, cliente.id)
    if erros:
        return jsonify(erro=" ".join(erros)), 400
    for nome, valor in campos.items():
        setattr(cliente, nome, valor)
    db.session.commit()
    return jsonify(perfil_json(cliente))


@bp.delete("")
@login_obrigatorio
def excluir():
    db.session.delete(cliente_logada())
    db.session.commit()
    session.clear()
    flash("Sua conta e seus dados foram excluídos.", "sucesso")
    return jsonify(mensagem="Conta excluída.")


@bp.put("/endereco")
@login_obrigatorio
def salvar_endereco():
    cliente = cliente_logada()
    dados = request.get_json(silent=True)
    campos, erros = ler_endereco(dados if isinstance(dados, dict) else {})
    if erros:
        return jsonify(erro=" ".join(erros)), 400

    endereco = endereco_principal(cliente.id)
    if endereco is None or Agendamento.query.filter_by(endereco_id=endereco.id).first():
        endereco = Endereco(cliente_id=cliente.id)
        db.session.add(endereco)
    for nome, valor in campos.items():
        setattr(endereco, nome, valor)
    db.session.commit()

    texto = f"{endereco.rua}, {endereco.numero} · {endereco.bairro}, {endereco.cidade}"
    return jsonify(id=endereco.id, texto=texto)
