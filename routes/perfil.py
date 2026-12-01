from flask import Blueprint, jsonify, request

from models import Agendamento, Endereco, db
from regras import endereco_principal, ler_endereco
from routes.auth import cliente_logada, login_obrigatorio

bp = Blueprint("perfil", __name__, url_prefix="/api/perfil")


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
