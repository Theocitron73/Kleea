"""Accès à Powens, sur une base SQLite en mémoire : aucun appel réseau, aucun accès à la vraie base."""
import os
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock
from urllib.parse import parse_qs, urlparse

# Valeurs factices posées AVANT l'import : load_dotenv() ne les écrase pas.
os.environ["DATABASE_URL"] = "postgresql://test:test@127.0.0.1:1/test"
os.environ["JWT_SECRET_KEY"] = "secret-de-test-suffisamment-long-pour-hs256"
os.environ["GEMINI_API_KEY"] = "test"
os.environ.pop("IBAN_ENCRYPTION_KEY", None)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.stdout.reconfigure(encoding="utf-8")

import jwt  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

import aide  # noqa: E402
from aide import partout  # noqa: E402
import main  # noqa: E402


def reponse_http(status=200, corps=None):
    return mock.Mock(status_code=status, text="detail-interne-powens", json=lambda: corps or {})


def entetes(utilisateur):
    return {"Authorization": "Bearer " + aide.create_access_token(data={"sub": utilisateur})}


class Base(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        with self.engine.begin() as conn:
            conn.execute(text("CREATE TABLE banned_ips (ip TEXT, banned_until TIMESTAMP)"))
            conn.execute(text("CREATE TABLE users (username TEXT, email TEXT, powens_token TEXT)"))
            conn.execute(text("INSERT INTO users VALUES ('theo', 'theo@exemple.fr', 'jeton-theo')"))
            conn.execute(text("INSERT INTO users VALUES ('aude', 'aude@exemple.fr', NULL)"))
            conn.execute(text("CREATE TABLE transactions (utilisateur TEXT)"))
            conn.execute(text("INSERT INTO transactions VALUES ('theo'), ('theo'), ('aude')"))
        for nom, valeur in (("engine", self.engine), ("POWENS_DOMAIN", "https://demo.biapi.pro"), ("POWENS_DOMAIN_HOST", "demo.biapi.pro")):
            patcher = partout(nom, valeur)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.get = self.demarrer(aide.requests, "get")
        self.post = self.demarrer(aide.requests, "post")
        self.client = TestClient(main.app)
        self.theo = entetes("theo")
        self.aude = entetes("aude")

    def demarrer(self, cible, nom):
        patcher = mock.patch.object(cible, nom)
        objet = patcher.start()
        self.addCleanup(patcher.stop)
        return objet

    def jeton_en_base(self, utilisateur):
        with self.engine.connect() as conn:
            return conn.execute(text("SELECT powens_token FROM users WHERE username = :u"), {"u": utilisateur}).scalar()


class CompteurDeTransactions(Base):
    def test_acces_reserve_au_compte(self):
        url = "/transactions/stats/count/theo"
        self.assertEqual(self.client.get(url).status_code, 401)
        self.assertEqual(self.client.get(url, headers=self.aude).status_code, 403)
        reponse = self.client.get(url, headers=self.theo)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()["user_transactions_count"], 2)


class JetonHorsDesUrl(Base):
    def test_toutes_les_routes_exigent_une_connexion(self):
        for url in ("/powens/connect-url?redirect_url=x", "/powens/accounts", "/powens/connections-and-accounts", "/import-powens", "/powens/connexion-active"):
            self.assertEqual(self.client.get(url).status_code, 401, url)
        self.get.assert_not_called()

    def test_un_jeton_passe_dans_l_url_est_ignore(self):
        self.get.return_value = reponse_http(200, {"accounts": []})
        self.client.get("/powens/accounts?user_token=jeton-pirate", headers=self.theo)
        self.assertEqual(self.get.call_args.kwargs["headers"]["Authorization"], "Bearer jeton-theo")

    def test_chaque_compte_utilise_son_jeton(self):
        with self.engine.begin() as conn:
            conn.execute(text("UPDATE users SET powens_token = 'jeton-aude' WHERE username = 'aude'"))
        self.get.return_value = reponse_http(200, {"accounts": []})
        self.client.get("/powens/accounts", headers=self.aude)
        self.assertEqual(self.get.call_args.kwargs["headers"]["Authorization"], "Bearer jeton-aude")

    def test_sans_banque_aucun_appel_a_powens(self):
        self.assertEqual(self.client.get("/powens/accounts", headers=self.aude).json(), [])
        vide = self.client.get("/powens/connections-and-accounts", headers=self.aude).json()
        self.assertEqual(vide["connections_count"], 0)
        self.assertEqual(self.client.get("/import-powens", headers=self.aude).status_code, 409)
        self.get.assert_not_called()

    def test_le_jeton_n_est_jamais_renvoye(self):
        self.assertEqual(self.client.get("/powens/connexion-active", headers=self.theo).json(), {"connecte": True})
        self.assertEqual(self.client.get("/powens/connexion-active", headers=self.aude).json(), {"connecte": False})

    def test_les_anciennes_routes_ont_disparu(self):
        self.assertEqual(self.client.get("/powens/recuperer-token?utilisateur=theo", headers=self.theo).status_code, 404)
        self.assertEqual(self.client.post("/powens/sauvegarder-token", json={"utilisateur": "theo", "user_token": "x"}, headers=self.theo).status_code, 404)
        self.assertEqual(self.client.get("/powens/transactions?user_token=x").status_code, 404)
        self.assertEqual(self.client.get("/powens/callback?code=x&state=theo").status_code, 405)

    def test_un_jeton_bancaire_expire_ne_deconnecte_pas_de_kleea(self):
        self.get.return_value = reponse_http(401)
        reponse = self.client.get("/powens/accounts", headers=self.theo)
        self.assertEqual(reponse.status_code, 502)
        self.assertNotIn("detail-interne-powens", reponse.text)


class StateSigne(Base):
    def state_de(self, entetes_compte):
        self.get.return_value = reponse_http(200, {"code": "code-temporaire"})
        url = self.client.get("/powens/connect-url?redirect_url=https://app/", headers=entetes_compte).json()["url"]
        return parse_qs(urlparse(url).query), url

    def echanger(self, state, entetes_compte, code="code-recu"):
        self.post.return_value = reponse_http(200, {"access_token": "nouveau-jeton"})
        return self.client.post("/powens/callback", json={"code": code, "state": state, "redirect_uri": "https://app/"}, headers=entetes_compte)

    def verifier_refus(self, reponse, utilisateur="aude", avant=None):
        self.assertEqual(reponse.status_code, 400)
        self.post.assert_not_called()
        self.assertEqual(self.jeton_en_base(utilisateur), avant)

    def test_le_lien_contient_un_state_signe_et_pas_le_jeton(self):
        params, url = self.state_de(self.theo)
        contenu = jwt.decode(params["state"][0], aide.SECRET_KEY, algorithms=[aide.ALGORITHM])
        self.assertEqual(contenu["sub"], "theo")
        self.assertEqual(params["code"], ["code-temporaire"])
        self.assertNotIn("jeton-theo", url)
        self.assertEqual(self.get.call_args.kwargs["headers"]["Authorization"], "Bearer jeton-theo")

    def test_sans_banque_le_lien_ne_demande_pas_de_code(self):
        params, _ = self.state_de(self.aude)
        self.assertNotIn("code", params)
        self.get.assert_not_called()

    def test_retour_valide_enregistre_le_jeton_sans_le_renvoyer(self):
        params, _ = self.state_de(self.aude)
        reponse = self.echanger(params["state"][0], self.aude)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json(), {"status": "success"})
        self.assertEqual(self.jeton_en_base("aude"), "nouveau-jeton")

    def test_le_state_d_un_autre_compte_est_refuse(self):
        params, _ = self.state_de(self.theo)
        self.verifier_refus(self.echanger(params["state"][0], self.aude))

    def test_impossible_de_viser_un_compte_avec_son_nom(self):
        self.verifier_refus(self.echanger("aude", self.theo), "theo", "jeton-theo")

    def test_state_falsifie_refuse(self):
        faux = jwt.encode({"sub": "aude", "usage": aide.POWENS_STATE_USAGE, "exp": datetime.now(timezone.utc) + timedelta(minutes=5)}, "autre-secret-suffisamment-long-pour-hs256", algorithm="HS256")
        self.verifier_refus(self.echanger(faux, self.aude))

    def test_state_expire_refuse(self):
        expire = jwt.encode({"sub": "aude", "usage": aide.POWENS_STATE_USAGE, "exp": datetime.now(timezone.utc) - timedelta(seconds=1)}, aide.SECRET_KEY, algorithm=aide.ALGORITHM)
        self.verifier_refus(self.echanger(expire, self.aude))

    def test_un_jeton_de_session_ne_vaut_pas_state(self):
        session = aide.create_access_token(data={"sub": "aude"})
        self.verifier_refus(self.echanger(session, self.aude))

    def test_retour_sans_connexion_refuse(self):
        params, _ = self.state_de(self.aude)
        reponse = self.client.post("/powens/callback", json={"code": "x", "state": params["state"][0]})
        self.assertEqual(reponse.status_code, 401)
        self.post.assert_not_called()

    def test_refus_de_powens_sans_fuite(self):
        params, _ = self.state_de(self.aude)
        self.post.return_value = reponse_http(400)
        reponse = self.client.post("/powens/callback", json={"code": "x", "state": params["state"][0]}, headers=self.aude)
        self.assertEqual(reponse.status_code, 502)
        self.assertNotIn("detail-interne-powens", reponse.text)
        self.assertIsNone(self.jeton_en_base("aude"))


class JetonChiffre(Base):
    def setUp(self):
        super().setUp()
        patcher = partout("cipher", aide.Fernet(aide.Fernet.generate_key()))
        patcher.start()
        self.addCleanup(patcher.stop)

    def connecter_aude(self):
        self.post.return_value = reponse_http(200, {"access_token": "nouveau-jeton"})
        self.get.return_value = reponse_http(200, {"code": "code-temporaire"})
        lien = self.client.get("/powens/connect-url?redirect_url=https://app/", headers=self.aude).json()["url"]
        state = parse_qs(urlparse(lien).query)["state"][0]
        reponse = self.client.post("/powens/callback", json={"code": "c", "state": state, "redirect_uri": "https://app/"}, headers=self.aude)
        self.assertEqual(reponse.status_code, 200, reponse.text)

    def test_un_nouveau_jeton_est_chiffre_en_base_et_relu_en_clair(self):
        self.connecter_aude()
        self.assertNotIn("nouveau-jeton", self.jeton_en_base("aude"))
        self.assertEqual(aide.jeton_powens_du_compte("aude"), "nouveau-jeton")
        self.get.return_value = reponse_http(200, {"accounts": []})
        self.client.get("/powens/accounts", headers=self.aude)
        self.assertEqual(self.get.call_args.kwargs["headers"]["Authorization"], "Bearer nouveau-jeton")

    def test_un_ancien_jeton_en_clair_reste_valable(self):
        self.assertEqual(self.jeton_en_base("theo"), "jeton-theo")
        self.assertEqual(aide.jeton_powens_du_compte("theo"), "jeton-theo")

    def test_le_chiffrement_est_lu_par_toutes_les_routes(self):
        with self.engine.begin() as conn:
            conn.execute(text("UPDATE users SET powens_token = :j WHERE username = 'theo'"), {"j": aide.chiffrer_jeton("jeton-theo")})
        self.get.return_value = reponse_http(200, {"accounts": []})
        self.assertEqual(self.client.get("/powens/connexion-active", headers=self.theo).status_code, 200)
        self.client.get("/powens/accounts", headers=self.theo)
        self.assertEqual(self.get.call_args.kwargs["headers"]["Authorization"], "Bearer jeton-theo")

    def test_aucune_lecture_directe_du_jeton_ne_reste_dans_le_code(self):
        source = aide.source_du_backend()
        self.assertNotIn("user_token = res[0]\n", source.replace("\r\n", "\n"))
        self.assertNotIn('{"token": access_token,', source)

    def test_sans_cle_le_comportement_ne_change_pas(self):
        with partout("cipher", None):
            self.assertEqual(aide.chiffrer_jeton("abc"), "abc")
            self.assertEqual(aide.dechiffrer_jeton("abc"), "abc")
            self.assertIsNone(aide.dechiffrer_jeton(None))


def jour(decalage):
    """Une date relative à aujourd'hui, à Paris : les tests ne dépendent pas du jour où ils tournent."""
    from routes.powens import PARIS
    return (datetime.now(PARIS).date() + timedelta(days=decalage)).isoformat()


class OperationsAVenir(Base):
    def test_les_operations_a_venir_sont_ignorees(self):
        from routes.powens import get_powens_transactions
        self.get.return_value = reponse_http(200, {"transactions": [
            {"id": 1, "wording": "CB CARREFOUR", "value": -42.0, "date": jour(-2), "coming": False},
            {"id": 2, "wording": "PRLV EN ATTENTE", "value": -9.99, "date": jour(-1), "coming": True},
            {"id": 3, "wording": "VIR SALAIRE", "value": 2500.0, "date": jour(0)},
        ]})
        self.assertEqual([tx["id"] for tx in get_powens_transactions("jeton-theo")], [1, 3])

    def test_une_date_de_debit_future_compte_comme_a_venir_meme_sans_le_drapeau(self):
        # Carte à débit différé : la banque envoie l'achat sans « coming », mais débité à la fin du mois.
        from routes.powens import get_powens_transactions
        self.get.return_value = reponse_http(200, {"transactions": [
            {"id": 1, "wording": "CB AMAZON", "value": -30.0, "date": jour(20), "rdate": jour(-1), "coming": False},
            {"id": 2, "wording": "PRLV EDF", "value": -60.0, "date": jour(1)},
            {"id": 3, "wording": "CB BOULANGERIE", "value": -4.5, "date": jour(0), "rdate": jour(0)},
        ]})
        self.assertEqual([tx["id"] for tx in get_powens_transactions("jeton-theo")], [3])

    def test_une_operation_retiree_par_la_banque_est_ignoree(self):
        from routes.powens import get_powens_transactions
        self.get.return_value = reponse_http(200, {"transactions": [
            {"id": 1, "wording": "CB EN ATTENTE", "value": -12.0, "date": jour(-3), "deleted": "2026-12-01 10:00:00"},
            {"id": 2, "wording": "CB DEFINITIVE", "value": -12.0, "date": jour(-2), "deleted": None},
        ]})
        self.assertEqual([tx["id"] for tx in get_powens_transactions("jeton-theo")], [2])

    def test_l_import_ne_propose_pas_les_operations_a_venir(self):
        with self.engine.begin() as conn:
            conn.execute(text("CREATE TABLE categories (nom TEXT, utilisateur TEXT)"))
        self.get.return_value = reponse_http(200, {"transactions": [
            {"id": 1, "id_account": 7, "wording": "CB CARREFOUR", "value": -42.0, "date": jour(-5), "coming": False},
            {"id": 2, "id_account": 7, "wording": "PRLV EN ATTENTE", "value": -9.99, "date": jour(-1), "coming": True},
            {"id": 3, "id_account": 7, "wording": "CB DIFFEREE", "value": -15.0, "date": jour(10)},
        ]})
        with mock.patch("routes.powens.get_mots_cles_rules", return_value=[]),              mock.patch("routes.powens.fetch_memoire_data", return_value=[]):
            reponse = self.client.get("/import-powens", params={"account_id": "7", "compte_nom": "CCP"}, headers=self.theo)
        self.assertEqual(reponse.status_code, 200, reponse.text)
        self.assertEqual([t["nom"] for t in reponse.json()], ["CB CARREFOUR"])

    def test_le_bouton_synchroniser_ne_compte_pas_les_operations_a_venir(self):
        # Le compteur « nouvelles opérations » (check-sync) passe par le même filtre que l'import.
        self.assertEqual(compter_nouvelles(self, [
            {"id": 1, "id_account": 7, "wording": "CB NOUVELLE", "value": -42.0, "date": jour(-2)},
            {"id": 2, "id_account": 7, "wording": "PRLV EN ATTENTE", "value": -9.99, "date": jour(-1), "coming": True},
            {"id": 3, "id_account": 7, "wording": "CB DIFFEREE", "value": -15.0, "date": jour(12)},
        ]), 1)


def compter_nouvelles(test, transactions, en_base=(), divisees=()):
    """Le nombre que montre le bouton Synchroniser, pour ces opérations Powens et cette base."""
    with test.engine.begin() as conn:
        conn.execute(text("DROP TABLE transactions"))
        conn.execute(text("CREATE TABLE transactions (utilisateur TEXT, date TEXT, montant REAL, compte TEXT, nom TEXT)"))
        conn.execute(text("CREATE TABLE split_sources (utilisateur TEXT, date TEXT, montant REAL, compte TEXT, nom TEXT)"))
        conn.execute(text("CREATE TABLE configuration (utilisateur TEXT, compte TEXT, powens_name TEXT)"))
        conn.execute(text("INSERT INTO configuration VALUES ('theo', 'CCP', NULL)"))
        for table, lignes in (("transactions", en_base), ("split_sources", divisees)):
            for date_, montant, nom in lignes:
                conn.execute(text(f"INSERT INTO {table} VALUES ('theo', :d, :m, 'CCP', :n)"), {"d": date_, "m": montant, "n": nom})
    test.get.side_effect = lambda url, **_: reponse_http(200, {"accounts": [{"id": 7}]} if url.endswith("/accounts") else {"transactions": transactions})
    with mock.patch("routes.powens.build_powens_account_id_to_kleea_map", return_value={"7": "CCP"}):
        reponse = test.client.get("/powens/check-sync/theo", headers=test.theo)
    test.assertEqual(reponse.status_code, 200, reponse.text)
    return reponse.json()["count"]


class CompteurDuBoutonSynchroniser(Base):
    """Le compteur ne doit compter que ce qu'un import ajouterait : sinon il reste à 1 après avoir tout importé."""

    def test_une_operation_divisee_n_est_plus_comptee_comme_nouvelle(self):
        # Divisée en deux, l'opération d'origine n'est plus dans `transactions` mais dans `split_sources`.
        powens = [{"id": 1, "id_account": 7, "wording": "CB CARREFOUR", "value": -42.0, "date": jour(-4)}]
        parties = [(jour(-4), -30.0, "Courses"), (jour(-4), -12.0, "Maison")]
        self.assertEqual(compter_nouvelles(self, powens, en_base=parties, divisees=[(jour(-4), -42.0, "CB CARREFOUR")]), 0)

    def test_deux_operations_identiques_le_meme_jour_ne_laissent_pas_une_nouvelle_en_trop(self):
        # Kleea n'en garde qu'une : l'import écarte la seconde comme doublon.
        powens = [
            {"id": 1, "id_account": 7, "wording": "CB CAFE DU COIN", "value": -2.5, "date": jour(-1)},
            {"id": 2, "id_account": 7, "wording": "CB CAFE DU COIN", "value": -2.5, "date": jour(-1)},
        ]
        self.assertEqual(compter_nouvelles(self, powens, en_base=[(jour(-1), -2.5, "CB CAFE DU COIN")]), 0)

    def test_meme_montant_le_meme_jour_mais_autre_commercant_reste_compte(self):
        powens = [
            {"id": 1, "id_account": 7, "wording": "CB BOULANGERIE PAUL", "value": -2.5, "date": jour(-1)},
            {"id": 2, "id_account": 7, "wording": "CB RELAY PRESSE", "value": -2.5, "date": jour(-1)},
        ]
        self.assertEqual(compter_nouvelles(self, powens, en_base=[(jour(-1), -2.5, "CB BOULANGERIE PAUL")]), 1)


class DetectionDesDoublonsALImport(unittest.TestCase):
    """is_duplicate_py : même compte et même montant au centime près."""

    EN_BASE = [{"id": 1, "date": "2026-11-30", "montant": -18.2, "nom": "FIGARO SAS", "compte": "CCP Theo"}]

    def doublon(self, **nouvelle):
        from imports_bancaires import is_duplicate_py
        tx = {"date": "2026-11-30", "montant": -18.2, "nom": "FIGARO SAS 84AVIGNON", "compte": "CCP Theo", **nouvelle}
        return is_duplicate_py(tx, self.EN_BASE, set())

    def test_meme_operation_meme_compte(self):
        self.assertTrue(self.doublon())

    def test_autre_compte_pas_un_doublon(self):
        self.assertFalse(self.doublon(compte="CCP Aude"))

    def test_un_centime_d_ecart_pas_un_doublon(self):
        self.assertFalse(self.doublon(montant=-18.19))

    def test_nom_de_compte_sans_espaces_ni_casse(self):
        self.assertTrue(self.doublon(compte="ccp-theo"))


if __name__ == "__main__":
    unittest.main()
