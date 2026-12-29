import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Sois le dernier joueur à ne pas avoir explosé.",
    steps: [
      {
        icon: "🎴",
        title: "Joue tes cartes",
        text: "À ton tour, joue autant de cartes que tu veux, ou aucune. Tu commences avec 7 cartes et un Désamorçage.",
      },
      {
        icon: "👇",
        title: "Pioche pour finir",
        text: "Pioche une carte : ton tour est fini. Attaque et Passer évitent cette pioche.",
      },
      {
        icon: "🙀",
        title: "Survis au chaton",
        text: "Tu pioches un Chaton qui explose ? Ton Désamorçage part tout seul et tu remets le chaton où tu veux dans la pioche, en secret. Sans Désamorçage, tu es éliminé.",
      },
      {
        icon: "🚫",
        title: "Dis Non !",
        text: "Après chaque action, les autres ont 7 secondes au plus pour l'annuler avec un Non !. Un autre Non ! annule le premier.",
      },
    ],
    refs: [
      {
        title: "Les cartes",
        items: [
          { icon: "🙀", label: "Chaton qui explose", text: "Un de moins que le nombre de joueurs. Tu exploses, sauf avec un Désamorçage." },
          { icon: "✂️", label: "Désamorçage", text: "6 cartes, dont une par joueur au départ. À 2 joueurs : 4 seulement. Se joue tout seul et te sauve d'un chaton." },
          { icon: "💢", label: "Attaque", text: "4 cartes. Finis ton tour sans piocher. Le suivant joue 2 tours. S'il attaque à son tour, les tours s'additionnent." },
          { icon: "⏭️", label: "Passer", text: "4 cartes. Finis ton tour sans piocher. Si on t'a attaqué, annule un seul tour." },
          { icon: "🤲", label: "Faveur", text: "4 cartes. Un joueur te donne la carte de son choix." },
          { icon: "🔀", label: "Mélanger", text: "4 cartes. Mélange la pioche." },
          { icon: "🔮", label: "Voir l'avenir", text: "5 cartes. Regarde en secret les 3 cartes du dessus de la pioche." },
          { icon: "🚫", label: "Non !", text: "5 cartes. Annule la carte d'un autre joueur, même hors de ton tour." },
          { icon: "🌮", label: "Tacochat", text: "4 cartes. Un chat : se joue par 2 ou par 3." },
          { icon: "🍉", label: "Pastèchat", text: "4 cartes. Un chat : se joue par 2 ou par 3." },
          { icon: "🥔", label: "Patatechat", text: "4 cartes. Un chat : se joue par 2 ou par 3." },
          { icon: "🧔", label: "Barbichat", text: "4 cartes. Un chat : se joue par 2 ou par 3." },
          { icon: "🌈", label: "Arc-en-chat", text: "4 cartes. Un chat : se joue par 2 ou par 3." },
        ],
      },
      {
        title: "Les combos de chats",
        items: [
          { icon: "2️⃣", label: "Deux chats identiques", text: "Vole une carte au hasard à un joueur." },
          { icon: "3️⃣", label: "Trois chats identiques", text: "Demande une carte précise à un joueur. S'il l'a, il te la donne. Sinon, tu n'as rien." },
        ],
      },
    ],
    end: "Quand tu exploses, tu es éliminé. Le dernier joueur en vie gagne.",
    tip: "Après un Désamorçage, remets le chaton tout en haut : c'est le joueur suivant qui le prend.",
  },
  en: {
    goal: "Be the last player who hasn't exploded.",
    steps: [
      {
        icon: "🎴",
        title: "Play your cards",
        text: "On your turn, play as many cards as you like, or none. You start with 7 cards and one Defuse.",
      },
      {
        icon: "👇",
        title: "Draw to finish",
        text: "Draw a card and your turn is over. Attack and Skip let you avoid that draw.",
      },
      {
        icon: "🙀",
        title: "Survive the kitten",
        text: "Drew an Exploding Kitten? Your Defuse plays itself and you secretly put the kitten back anywhere in the deck. No Defuse means you're out.",
      },
      {
        icon: "🚫",
        title: "Say Nope!",
        text: "After every action, the others have up to 7 seconds to cancel it with a Nope. Another Nope cancels the first one.",
      },
    ],
    refs: [
      {
        title: "The cards",
        items: [
          { icon: "🙀", label: "Exploding Kitten", text: "One fewer than the number of players. You explode, unless you have a Defuse." },
          { icon: "✂️", label: "Defuse", text: "6 cards, one per player at the start. With 2 players: only 4. Plays itself and saves you from a kitten." },
          { icon: "💢", label: "Attack", text: "4 cards. End your turn without drawing. The next player takes 2 turns. If they attack too, the turns add up." },
          { icon: "⏭️", label: "Skip", text: "4 cards. End your turn without drawing. If you were attacked, it cancels one turn only." },
          { icon: "🤲", label: "Favor", text: "4 cards. A player gives you a card of their choice." },
          { icon: "🔀", label: "Shuffle", text: "4 cards. Shuffles the deck." },
          { icon: "🔮", label: "See the Future", text: "5 cards. Secretly look at the top 3 cards of the deck." },
          { icon: "🚫", label: "Nope", text: "5 cards. Cancels another player's card, even when it isn't your turn." },
          { icon: "🌮", label: "Tacocat", text: "4 cards. A cat: play 2 or 3 together." },
          { icon: "🍉", label: "Cattermelon", text: "4 cards. A cat: play 2 or 3 together." },
          { icon: "🥔", label: "Potato Cat", text: "4 cards. A cat: play 2 or 3 together." },
          { icon: "🧔", label: "Beard Cat", text: "4 cards. A cat: play 2 or 3 together." },
          { icon: "🌈", label: "Rainbow Cat", text: "4 cards. A cat: play 2 or 3 together." },
        ],
      },
      {
        title: "Cat combos",
        items: [
          { icon: "2️⃣", label: "Two identical cats", text: "Steal a random card from a player." },
          { icon: "3️⃣", label: "Three identical cats", text: "Ask a player for a specific card. If they have it, it's yours. If not, you get nothing." },
        ],
      },
    ],
    end: "When you explode, you're out. The last player alive wins.",
    tip: "After a Defuse, put the kitten right on top: the next player will draw it.",
  },
};

export default rules;
