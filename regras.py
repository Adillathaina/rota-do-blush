import re
from datetime import datetime, time, timedelta, timezone

from models import Agendamento, Endereco, Maquiadora

FUSO_ARAGUAINA = timezone(timedelta(hours=-3))
HORARIOS = ["08:00", "09:30", "11:00", "14:00", "15:30", "17:00", "18:30", "19:30"]
DIAS_DE_ANTECEDENCIA = 90


def agora():
    return datetime.now(FUSO_ARAGUAINA).replace(tzinfo=None)


def data_valida(dia):
    hoje = agora().date()
    return hoje <= dia <= hoje + timedelta(days=DIAS_DE_ANTECEDENCIA)


def endereco_principal(cliente_id):
    return (Endereco.query.filter_by(cliente_id=cliente_id)
            .order_by(Endereco.id.desc()).first())


def maquiadora_livre(dia, horario, ignorar=None):
    consulta = Agendamento.query.filter_by(data=dia, horario=horario)
    if ignorar:
        consulta = consulta.filter(Agendamento.id != ignorar)
    ocupadas = [ag.maquiadora_id for ag in consulta]
    return (Maquiadora.query.filter(Maquiadora.id.not_in(ocupadas))
            .order_by(Maquiadora.id).first())


def cliente_ocupada(cliente_id, dia, horario, ignorar=None):
    if cliente_id is None:
        return False
    consulta = Agendamento.query.filter_by(cliente_id=cliente_id, data=dia, horario=horario)
    if ignorar:
        consulta = consulta.filter(Agendamento.id != ignorar)
    return consulta.first() is not None


def horarios_do_dia(dia, cliente_id, ignorar=None):
    momento = agora()
    lista = []
    for texto in HORARIOS:
        horario = time.fromisoformat(texto)
        ja_passou = datetime.combine(dia, horario) <= momento
        disponivel = (not ja_passou
                      and maquiadora_livre(dia, horario, ignorar) is not None
                      and not cliente_ocupada(cliente_id, dia, horario, ignorar))
        lista.append({"horario": texto, "disponivel": disponivel})
    return lista

def ler_endereco(dados):
    campos = {nome: str(dados.get(nome) or "").strip()
              for nome in ("cep", "rua", "numero", "bairro", "cidade")}
    campos["cep"] = re.sub(r"\D", "", campos["cep"])

    erros = []
    if not re.fullmatch(r"77[0-9]{6}", campos["cep"]):
        erros.append("Informe um CEP válido. Atendemos apenas Araguaína e região (TO).")
    if not campos["rua"] or not campos["bairro"] or not campos["cidade"]:
        erros.append("Preencha rua, bairro e cidade.")
    if len(campos["rua"]) > 150 or len(campos["bairro"]) > 100 or len(campos["cidade"]) > 100:
        erros.append("Rua, bairro ou cidade com texto longo demais.")
    if not campos["numero"] or len(campos["numero"]) > 10:
        erros.append("Informe o número da casa (até 10 caracteres).")
    return campos, erros
