"""Testes automáticos do Rota do Blush (Etapa 3, Passo 8).

Rodam num banco SQLite na memória: não tocam no Neon.
Para rodar: python -m pytest -v
"""
from datetime import timedelta

import pytest

import seed
from app import create_app
from models import Agendamento, Cliente, Servico, db
from regras import agora


@pytest.fixture
def app():
    app = create_app({"TESTING": True, "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:"})
    with app.app_context():
        db.create_all()
        seed.popular()
        yield app
        db.session.remove()
        db.drop_all()


@pytest.fixture
def cliente(app):
    return app.test_client()


def cadastrar(cliente, email="teste9@rotadoblush.com", **extra):
    dados = {"nome": "Maria Teste", "telefone": "(63) 99999-0009", "email": email,
             "senha": "123456", "cep": "77800-000", "rua": "Rua das Palmeiras",
             "numero": "123", "bairro": "Setor Central", "cidade": "Araguaína",
             "aceite": "sim"}
    dados.update(extra)
    return cliente.post("/cadastro", data=dados)


def dia_futuro(dias=3):
    return (agora().date() + timedelta(days=dias)).isoformat()


def agendar(cliente, data=None, horario="14:00", servico="Make Glam"):
    servico_id = Servico.query.filter_by(nome=servico).first().id
    return cliente.post("/api/agendamentos", json={
        "servico_id": servico_id, "data": data or dia_futuro(),
        "horario": horario, "forma_pagamento": "Pix"})


# 1. Telas e API protegidas
def test_sem_login_redireciona_e_api_responde_401(cliente):
    resposta = cliente.get("/meus-agendamentos")
    assert resposta.status_code == 302
    assert "/login" in resposta.headers["Location"]
    assert cliente.get("/api/agendamentos").status_code == 401


# 2. Login com senha errada
def test_login_com_senha_errada(cliente):
    cadastrar(cliente)
    cliente.post("/logout")
    resposta = cliente.post("/login", data={"email": "teste9@rotadoblush.com", "senha": "errada"})
    assert resposta.status_code == 401
    assert "Email ou senha incorretos" in resposta.get_data(as_text=True)


# 3. Cadastro guarda hash e telefone só com números
def test_cadastro_grava_hash_e_telefone_limpo(cliente):
    assert cadastrar(cliente).status_code == 302
    nova = Cliente.query.filter_by(email="teste9@rotadoblush.com").first()
    assert nova.senha_hash != "123456"
    assert nova.conferir_senha("123456")
    assert nova.telefone == "63999990009"


# 4. Email repetido
def test_cadastro_com_email_repetido(cliente):
    cadastrar(cliente)
    cliente.post("/logout")
    resposta = cadastrar(cliente)
    assert resposta.status_code == 400
    assert "Este email já está cadastrado" in resposta.get_data(as_text=True)


# Passo 5: aceite obrigatório
def test_cadastro_sem_aceite_da_politica(cliente):
    resposta = cadastrar(cliente, aceite="")
    assert resposta.status_code == 400
    assert "aceite a Política de Privacidade" in resposta.get_data(as_text=True)


# 5. Telas abrem
def test_telas_abrem(cliente):
    glam = Servico.query.filter_by(nome="Make Glam").first()
    for rota in ["/", f"/categoria/{glam.categoria_id}", f"/servico/{glam.id}",
                 f"/agendar/{glam.id}", "/busca?q=glam", "/login", "/cadastro",
                 "/privacidade", "/offline", "/manifest.json", "/service-worker.js"]:
        assert cliente.get(rota).status_code == 200, rota


# 6. Textos do Figma
def test_textos_do_figma(cliente):
    assert "Olá, pronta para brilhar hoje?" in cliente.get("/").get_data(as_text=True)
    glam = Servico.query.filter_by(nome="Make Glam").first()
    assert "4,9 (128 avaliações)" in cliente.get(f"/servico/{glam.id}").get_data(as_text=True)


# 7. Busca
def test_busca_glam(cliente):
    nomes = [s["nome"] for s in cliente.get("/api/servicos?busca=glam").get_json()]
    assert "Make Glam" in nomes


# 8. Catálogo
def test_api_do_catalogo(cliente):
    categorias = cliente.get("/api/categorias").get_json()
    assert len(categorias) == 4
    social = next(c for c in categorias if c["nome"] == "Maquiagem Social")
    assert len(cliente.get(f"/api/categorias/{social['id']}/servicos").get_json()) == 4


# 9. Agendar, consultar, remarcar e cancelar
def test_ciclo_completo_do_agendamento(cliente):
    cadastrar(cliente)
    resposta = agendar(cliente)
    assert resposta.status_code == 201
    ag_id = resposta.get_json()["id"]

    lista = cliente.get("/api/agendamentos").get_json()
    assert [ag["id"] for ag in lista] == [ag_id]

    resposta = cliente.put(f"/api/agendamentos/{ag_id}",
                           json={"data": dia_futuro(4), "horario": "09:30"})
    assert resposta.status_code == 200
    assert resposta.get_json()["status"] == "remarcado"

    assert cliente.delete(f"/api/agendamentos/{ag_id}").status_code == 200
    assert cliente.delete(f"/api/agendamentos/{ag_id}").status_code == 404
    assert db.session.get(Agendamento, ag_id) is None


# 10. Data passada ou horário fora da lista
def test_data_passada_e_horario_invalido(cliente):
    cadastrar(cliente)
    ontem = (agora().date() - timedelta(days=1)).isoformat()
    assert agendar(cliente, data=ontem).status_code == 400
    assert agendar(cliente, horario="10:15").status_code == 400


# 11. Três clientes no mesmo horário com duas maquiadoras
def test_terceira_cliente_no_mesmo_horario_recebe_409(app):
    data = dia_futuro(5)
    for numero in (1, 2, 3):
        cliente = app.test_client()
        cadastrar(cliente, email=f"mesmo{numero}@rotadoblush.com")
        resposta = agendar(cliente, data=data, horario="11:00")
        assert resposta.status_code == (409 if numero == 3 else 201)
    horarios = cliente.get(f"/api/horarios?data={data}").get_json()
    assert {"horario": "11:00", "disponivel": False} in horarios


# 12. Uma cliente não mexe no agendamento da outra
def test_cliente_b_nao_ve_agendamento_da_cliente_a(app):
    a, b = app.test_client(), app.test_client()
    cadastrar(a, email="a@rotadoblush.com")
    ag_id = agendar(a).get_json()["id"]
    cadastrar(b, email="b@rotadoblush.com")
    assert b.delete(f"/api/agendamentos/{ag_id}").status_code == 404
    assert b.put(f"/api/agendamentos/{ag_id}",
                 json={"data": dia_futuro(6), "horario": "08:00"}).status_code == 404
    assert b.get(f"/confirmacao/{ag_id}").status_code == 404


# 13. Agendar sem endereço (contas antigas)
def test_agendar_sem_endereco(cliente):
    cadastrar(cliente)
    nova = Cliente.query.filter_by(email="teste9@rotadoblush.com").first()
    for endereco in list(nova.enderecos):
        db.session.delete(endereco)
    db.session.commit()
    resposta = agendar(cliente)
    assert resposta.status_code == 400
    assert "endereço" in resposta.get_json()["erro"]


# 14. Editar perfil e endereço
def test_editar_perfil_e_endereco(cliente):
    cadastrar(cliente)
    resposta = cliente.put("/api/perfil", json={
        "nome": "Maria Editada", "telefone": "63988887777", "email": "editada@rotadoblush.com"})
    assert resposta.status_code == 200
    assert resposta.get_json()["nome"] == "Maria Editada"

    resposta = cliente.put("/api/perfil/endereco", json={
        "cep": "77804-000", "rua": "Rua Nova", "numero": "45",
        "bairro": "Centro", "cidade": "Araguaína"})
    assert resposta.status_code == 200
    assert cliente.get("/api/perfil").get_json()["endereco"]["rua"] == "Rua Nova"


# 15. Excluir conta
def test_excluir_conta(cliente):
    cadastrar(cliente)
    agendar(cliente)
    assert cliente.delete("/api/perfil").status_code == 200
    assert Cliente.query.filter_by(email="teste9@rotadoblush.com").first() is None
    assert Agendamento.query.count() == 0
    assert cliente.get("/api/perfil").status_code == 401