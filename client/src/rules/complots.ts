import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Sois le dernier joueur à qui il reste une carte cachée.",
    steps: [
      {
        icon: "🎴",
        title: "Regarde tes cartes",
        text: "Tu as 2 cartes rôle secrètes et 2 pièces. Chaque carte est une vie : quand tu en perds une, tu choisis laquelle montrer.",
      },
      {
        icon: "🎬",
        title: "Choisis une action",
        text: "À ton tour, fais une seule action. Certaines demandent un rôle, mais tu peux mentir : personne ne voit tes cartes.",
      },
      {
        icon: "🤥",
        title: "Crie Menteur !",
        text: "Tout le monde a 15 secondes pour réagir. Si le joueur mentait, il perd une carte. S'il disait vrai, c'est toi qui en perds une, et il remplace la carte montrée.",
      },
      {
        icon: "✋",
        title: "Bloque l'action",
        text: "Certains rôles bloquent une action. Là aussi tu peux mentir, et on peut te traiter de menteur.",
      },
    ],
    refs: [
      {
        title: "Les actions",
        items: [
          { icon: "🪙", label: "Revenu", text: "+1 pièce. Personne ne peut l'empêcher." },
          { icon: "🤝", label: "Aide étrangère", text: "+2 pièces. Sans rôle, mais un Duc peut la bloquer." },
          { icon: "👑", label: "Taxe (Duc)", text: "+3 pièces. Ne se bloque pas, mais on peut te traiter de menteur." },
          { icon: "⚓", label: "Voler (Capitaine)", text: "Prends jusqu'à 2 pièces à un joueur. Il peut bloquer avec un Capitaine." },
          { icon: "🗡️", label: "Assassiner (Assassin)", text: "Paie 3 pièces : un joueur perd une carte. Il peut bloquer avec une Comtesse. Les pièces sont perdues dans tous les cas." },
          { icon: "💥", label: "Coup d'État", text: "Paie 7 pièces : un joueur perd une carte. Impossible à bloquer. Obligatoire dès 10 pièces." },
        ],
      },
      {
        title: "Les rôles (3 cartes de chaque, 4 à 6 joueurs)",
        items: [
          { icon: "👑", label: "Duc", text: "Permet la Taxe. Bloque l'Aide étrangère de n'importe qui." },
          { icon: "🗡️", label: "Assassin", text: "Permet d'Assassiner. Ne bloque rien." },
          { icon: "⚓", label: "Capitaine", text: "Permet de Voler. Bloque un vol contre toi." },
          { icon: "🛡️", label: "Comtesse", text: "Pas d'action. Bloque un assassinat contre toi." },
        ],
      },
    ],
    end: "Sans carte cachée, tu es éliminé. Le dernier joueur en jeu gagne.",
    tip: "Mens tôt, tant que tu as tes deux cartes : te faire prendre coûte une vie, pas la partie.",
  },
  en: {
    goal: "Be the last player with a hidden card left.",
    steps: [
      {
        icon: "🎴",
        title: "Look at your cards",
        text: "You have 2 secret role cards and 2 coins. Each card is a life: when you lose one, you choose which to reveal.",
      },
      {
        icon: "🎬",
        title: "Pick an action",
        text: "On your turn, take one action. Some need a role, but you can lie: nobody sees your cards.",
      },
      {
        icon: "🤥",
        title: "Call Liar!",
        text: "Everyone has 15 seconds to react. If the player was lying, they lose a card. If it was true, you lose one, and they replace the card they showed.",
      },
      {
        icon: "✋",
        title: "Block the action",
        text: "Some roles block an action. You can lie here too, and you can be called a liar.",
      },
    ],
    refs: [
      {
        title: "The actions",
        items: [
          { icon: "🪙", label: "Income", text: "+1 coin. Nobody can stop it." },
          { icon: "🤝", label: "Foreign aid", text: "+2 coins. Needs no role, but a Duke can block it." },
          { icon: "👑", label: "Tax (Duke)", text: "+3 coins. Can't be blocked, but you can be called a liar." },
          { icon: "⚓", label: "Steal (Captain)", text: "Take up to 2 coins from a player. They can block with a Captain." },
          { icon: "🗡️", label: "Assassinate (Assassin)", text: "Pay 3 coins: a player loses a card. They can block with a Contessa. The coins are gone either way." },
          { icon: "💥", label: "Coup", text: "Pay 7 coins: a player loses a card. Can't be blocked. Mandatory from 10 coins." },
        ],
      },
      {
        title: "The roles (3 cards each, 4 with 6 players)",
        items: [
          { icon: "👑", label: "Duke", text: "Allows Tax. Blocks anyone's Foreign aid." },
          { icon: "🗡️", label: "Assassin", text: "Allows Assassinate. Blocks nothing." },
          { icon: "⚓", label: "Captain", text: "Allows Steal. Blocks a steal against you." },
          { icon: "🛡️", label: "Contessa", text: "No action. Blocks an assassination against you." },
        ],
      },
    ],
    end: "With no hidden card left, you're out. The last player in the game wins.",
    tip: "Lie early, while you still have both cards: getting caught costs you a life, not the game.",
  },
};

export default rules;
