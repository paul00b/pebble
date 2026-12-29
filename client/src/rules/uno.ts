import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Vide ta main avant tous les autres.",
    steps: [
      {
        icon: "🎴",
        title: "Pose une carte",
        text: "À ton tour, pose une carte de la même couleur, du même chiffre ou du même symbole que celle du dessus. Un Joker va sur tout.",
      },
      {
        icon: "👇",
        title: "Pioche si besoin",
        text: "Rien à poser ? Pioche. Si la carte piochée est jouable, tu peux la poser ou la garder. Sinon, ton tour passe. L'hôte peut durcir cette règle dans les réglages.",
      },
      {
        icon: "💥",
        title: "Subis les +2 et +4",
        text: "Si on te pose un +2 ou un +4, tu prends les cartes et tu passes ton tour. L'hôte peut autoriser à répondre par la même carte pour passer l'addition au suivant.",
      },
      {
        icon: "📣",
        title: "Crie UNO !",
        text: "Le bouton UNO s'active dès que tu as 2 cartes. Appuie avant ou juste après avoir posé l'avant-dernière.",
      },
      {
        icon: "👀",
        title: "Contre les oublis",
        text: "Un joueur a une seule carte et n'a pas crié UNO ? Appuie sur « Contre ! » et il pioche une pénalité.",
      },
    ],
    refs: [
      {
        title: "Les 108 cartes",
        items: [
          { icon: "🔢", label: "Chiffres 0 à 9", text: "76 cartes en 4 couleurs : un 0 et deux de chaque chiffre par couleur. Pas d'effet." },
          { icon: "⊘", label: "Passe ton tour", text: "8 cartes. Le joueur suivant ne joue pas." },
          { icon: "⇄", label: "Inversion", text: "8 cartes. Le sens du jeu change. À 2 joueurs, tu rejoues." },
          { icon: "+2", label: "Plus deux", text: "8 cartes. Le suivant prend 2 cartes et passe son tour." },
          { icon: "★", label: "Joker", text: "4 cartes. Se pose sur tout. Tu choisis la couleur." },
          { icon: "+4", label: "Joker plus quatre", text: "4 cartes. Se pose à tout moment. Tu choisis la couleur, le suivant prend 4 cartes et passe son tour." },
        ],
      },
      {
        title: "Les points",
        items: [
          { icon: "🔢", label: "Chiffre", text: "Sa valeur, de 0 à 9." },
          { icon: "⊘", label: "Passe, Inversion, +2", text: "20 points." },
          { icon: "★", label: "Joker et +4", text: "50 points." },
        ],
      },
    ],
    end: "Le premier qui n'a plus de cartes gagne la manche et marque les points restés dans les mains des autres. Si l'hôte a fixé un score à atteindre, on enchaîne les manches jusque-là.",
    tip: "Garde un Joker pour la fin : il se pose toujours.",
  },
  en: {
    goal: "Empty your hand before everyone else.",
    steps: [
      {
        icon: "🎴",
        title: "Play a card",
        text: "On your turn, play a card with the same color, number or symbol as the top one. A Wild goes on anything.",
      },
      {
        icon: "👇",
        title: "Draw if stuck",
        text: "Nothing to play? Draw. If the drawn card fits, you can play it or keep it. Otherwise your turn ends. The host can make this rule stricter in the settings.",
      },
      {
        icon: "💥",
        title: "Take +2 and +4",
        text: "If you get hit by a +2 or a +4, you take the cards and lose your turn. The host can let you answer with the same card to pass the total on.",
      },
      {
        icon: "📣",
        title: "Shout UNO!",
        text: "The UNO button lights up once you have 2 cards. Press it before or right after playing your second-to-last card.",
      },
      {
        icon: "👀",
        title: "Catch the forgetful",
        text: "Someone has one card and didn't call UNO? Press \"Catch!\" and they draw a penalty.",
      },
    ],
    refs: [
      {
        title: "The 108 cards",
        items: [
          { icon: "🔢", label: "Numbers 0 to 9", text: "76 cards in 4 colors: one 0 and two of every other number per color. No effect." },
          { icon: "⊘", label: "Skip", text: "8 cards. The next player loses their turn." },
          { icon: "⇄", label: "Reverse", text: "8 cards. Play changes direction. With 2 players, you go again." },
          { icon: "+2", label: "Draw two", text: "8 cards. The next player takes 2 cards and loses their turn." },
          { icon: "★", label: "Wild", text: "4 cards. Goes on anything. You pick the color." },
          { icon: "+4", label: "Wild draw four", text: "4 cards. Playable at any time. You pick the color, the next player takes 4 cards and loses their turn." },
        ],
      },
      {
        title: "Points",
        items: [
          { icon: "🔢", label: "Number", text: "Its value, 0 to 9." },
          { icon: "⊘", label: "Skip, Reverse, +2", text: "20 points." },
          { icon: "★", label: "Wild and +4", text: "50 points." },
        ],
      },
    ],
    end: "The first player with no cards wins the round and scores the points left in the other hands. If the host set a target score, you play rounds until someone reaches it.",
    tip: "Save a Wild for the end: it can always be played.",
  },
};

export default rules;
