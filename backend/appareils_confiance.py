"""Appareils de confiance : après un bon code de double authentification, un navigateur peut s'en passer pendant 30 jours.

Le navigateur garde un jeton aléatoire dans un cookie HttpOnly ; la base n'en garde que l'empreinte. Le mot de passe reste
toujours demandé : seul le code est épargné. Changer de mot de passe ou désactiver la double authentification
oublie tous les appareils, et la personne peut les oublier elle-même depuis son profil.
"""
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Request, Response
from sqlalchemy import text
from sqlalchemy.exc import OperationalError, ProgrammingError

from base import en_utc, engine
from journaux import logger

COOKIE_APPAREIL = "kleea_appareil"
DUREE_CONFIANCE = timedelta(days=30)
APPAREILS_MAX = 10  # Au-delà, les plus anciens sont oubliés.


def empreinte(jeton: str) -> str:
    return hashlib.sha256(jeton.encode()).hexdigest()


def table_absente(erreur: Exception) -> bool:
    """Le serveur peut tourner avant la migration qui crée la table : on fait alors comme s'il n'y avait aucun appareil."""
    message = str(erreur).lower()
    return 'relation "appareils_confiance" does not exist' in message or "no such table: appareils_confiance" in message


def retenir_appareil(utilisateur: str, request: Request, response: Response) -> bool:
    """Enregistre ce navigateur comme appareil de confiance et lui pose son cookie. Faux si la table n'existe pas encore."""
    jeton = secrets.token_urlsafe(32)
    maintenant = datetime.now(timezone.utc)
    agent = (request.headers.get("user-agent") or "")[:300] or None
    try:
        with engine.begin() as conn:
            conn.execute(
                text("""INSERT INTO appareils_confiance (utilisateur, empreinte, appareil, cree_le, expire_le, utilise_le)
                        VALUES (:u, :e, :a, :c, :x, :c)"""),
                {"u": utilisateur, "e": empreinte(jeton), "a": agent, "c": maintenant, "x": maintenant + DUREE_CONFIANCE},
            )
            conn.execute(
                text("""DELETE FROM appareils_confiance WHERE utilisateur = :u AND id NOT IN (
                            SELECT id FROM appareils_confiance WHERE utilisateur = :u ORDER BY cree_le DESC, id DESC LIMIT :n)"""),
                {"u": utilisateur, "n": APPAREILS_MAX},
            )
    except (ProgrammingError, OperationalError) as e:
        if table_absente(e):
            logger.warning("Appareils de confiance indisponibles : la table n'existe pas encore")
            return False
        raise
    response.set_cookie(
        COOKIE_APPAREIL, jeton, max_age=int(DUREE_CONFIANCE.total_seconds()),
        httponly=True, secure=True, samesite="lax", path="/",
    )
    return True


def appareil_reconnu(utilisateur: str, request: Request) -> bool:
    """Vrai si ce navigateur porte un jeton de confiance encore valable pour ce compte précis."""
    jeton = request.cookies.get(COOKIE_APPAREIL)
    if not jeton or len(jeton) > 200:
        return False
    maintenant = datetime.now(timezone.utc)
    try:
        with engine.begin() as conn:
            ligne = conn.execute(
                text("SELECT id, expire_le FROM appareils_confiance WHERE empreinte = :e AND utilisateur = :u"),
                {"e": empreinte(jeton), "u": utilisateur},
            ).first()
            if not ligne:
                return False
            if en_utc(ligne[1]) <= maintenant:
                conn.execute(text("DELETE FROM appareils_confiance WHERE id = :i"), {"i": ligne[0]})
                return False
            conn.execute(text("UPDATE appareils_confiance SET utilise_le = :m WHERE id = :i"), {"m": maintenant, "i": ligne[0]})
            return True
    except (ProgrammingError, OperationalError) as e:
        if table_absente(e):
            return False
        raise


def nombre_appareils(utilisateur: str) -> int:
    try:
        with engine.connect() as conn:
            return conn.execute(
                text("SELECT COUNT(*) FROM appareils_confiance WHERE utilisateur = :u AND expire_le > :m"),
                {"u": utilisateur, "m": datetime.now(timezone.utc)},
            ).scalar() or 0
    except (ProgrammingError, OperationalError) as e:
        if table_absente(e):
            return 0
        raise


def oublier_appareils(utilisateur: str) -> int:
    """Retire la confiance à tous les appareils du compte : le prochain passage redemandera un code."""
    try:
        with engine.begin() as conn:
            return conn.execute(text("DELETE FROM appareils_confiance WHERE utilisateur = :u"), {"u": utilisateur}).rowcount or 0
    except (ProgrammingError, OperationalError) as e:
        if table_absente(e):
            return 0
        raise


def effacer_cookie_appareil(response: Response) -> None:
    response.delete_cookie(COOKIE_APPAREIL, path="/", httponly=True, secure=True, samesite="lax")
