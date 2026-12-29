import type { Strings } from "./i18n/types";

// Everything the server can refuse (`error.*`) or announce (`notice.*`), plus
// the store's own connection messages. The server only ever sends the keys.

const en: Strings = {
  "error.roomNotFound": "This room doesn't exist anymore. Check the code.",
  "error.roomFull": "This room is full ({max} players max).",
  "error.noSeat": "Pick a name to join the room.",
  "error.kicked": "The host removed you from this room. Try again in a few minutes.",
  "error.serverFull": "Too many rooms open right now. Try again in a minute.",
  "error.tooFast": "Easy there! Wait a second and try again.",
  "error.badRequest": "Something's off. Reload the page and try again.",
  "error.timeout": "The server isn't answering. Check your connection and try again.",
  "error.notInRoom": "You're not in the room anymore.",
  "error.hostOnly": "Only the host can start the game.",
  "error.needPlayers": "You need at least {min} players.",
  "error.tooManyPlayers": "This game takes {max} players max. Pick another one.",
  "error.startFailed": "The game couldn't start. Try again.",

  "notice.kicked": "The host removed you from the room.",
  "notice.leftElsewhere": "You left the room from another tab.",
  "notice.seatExpired": "You were away too long, your seat is gone.",
  "notice.roomGone": "This room doesn't exist anymore.",
  "notice.playerLeft": "{name} left. The game goes on.",
  "notice.newHost": "{name} is now the host.",
  "notice.gameCrashed": "The game hit a bug. Back to the lobby, sorry!",
  "notice.serverRestart": "Pebble is updating. Back in a minute!",
  "notice.backAgain": "Go back once more to leave the room.",
};

const fr: Strings = {
  "error.roomNotFound": "Ce salon n'existe plus. Vérifie le code.",
  "error.roomFull": "Ce salon est complet ({max} joueurs max).",
  "error.noSeat": "Choisis un nom pour entrer dans le salon.",
  "error.kicked": "L'hôte a retiré ta place dans ce salon. Réessaie dans quelques minutes.",
  "error.serverFull": "Trop de salons ouverts en ce moment. Réessaie dans une minute.",
  "error.tooFast": "Doucement ! Attends une seconde et réessaie.",
  "error.badRequest": "Il y a un souci. Recharge la page et réessaie.",
  "error.timeout": "Le serveur ne répond pas. Vérifie ta connexion et réessaie.",
  "error.notInRoom": "Tu n'es plus dans le salon.",
  "error.hostOnly": "Seul l'hôte peut lancer la partie.",
  "error.needPlayers": "Il faut au moins {min} joueurs.",
  "error.tooManyPlayers": "Ce jeu se joue à {max} maximum. Choisis-en un autre.",
  "error.startFailed": "La partie n'a pas pu démarrer. Réessaie.",

  "notice.kicked": "L'hôte a retiré ta place dans le salon.",
  "notice.leftElsewhere": "Tu as quitté le salon depuis un autre onglet.",
  "notice.seatExpired": "Ta place a été libérée après une longue absence.",
  "notice.roomGone": "Ce salon n'existe plus.",
  "notice.playerLeft": "{name} a quitté la partie. On continue.",
  "notice.newHost": "{name} est maintenant l'hôte.",
  "notice.gameCrashed": "Le jeu a planté. Retour au salon, désolé !",
  "notice.serverRestart": "Pebble se met à jour. On revient dans une minute !",
  "notice.backAgain": "Encore un retour pour quitter le salon.",
};

export default { en, fr };
