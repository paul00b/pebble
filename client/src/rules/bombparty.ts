import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Trouve un mot avec la syllabe affichée avant que la bombe explose.",
    steps: [
      {
        icon: "💣",
        title: "Reçois la bombe",
        text: "Elle passe de joueur en joueur. Quand elle est chez toi, une syllabe s'affiche, par exemple TIO.",
      },
      {
        icon: "⌨️",
        title: "Tape un mot",
        text: "La syllabe peut être n'importe où dans le mot : action, natation, stationner. Les accents ne comptent pas, et un mot ne sert qu'une fois.",
      },
      {
        icon: "🏃",
        title: "Passe-la vite",
        text: "Mot accepté : la bombe file au joueur suivant avec une nouvelle syllabe. La mèche raccourcit au fil de la partie.",
      },
      {
        icon: "💥",
        title: "Évite l'explosion",
        text: "Mèche finie : tu perds une vie. Plus de vie, tu es éliminé. La syllabe ratée peut rester pour le suivant.",
      },
    ],
    refs: [
      {
        title: "Bon à savoir",
        items: [
          { icon: "❤️", label: "Gagner une vie", text: "Joue des mots qui utilisent toutes les lettres affichées sous ton champ. K, Q, W, X, Y et Z ne comptent pas." },
          { icon: "✅", label: "Accepté", text: "Conjugaisons, pluriels, mots composés, argot courant, pays, villes et prénoms." },
          { icon: "🚫", label: "Refusé", text: "Moins de 3 lettres, mot déjà joué, ou mot absent du dictionnaire. Tu peux réessayer tant que la bombe n'a pas explosé." },
        ],
      },
    ],
    end: "Le dernier joueur en vie gagne.",
    tip: "Pense aux verbes conjugués et aux mots en -tion, -ment ou -age.",
  },
  en: {
    goal: "Find a word containing the syllable before the bomb goes off.",
    steps: [
      {
        icon: "💣",
        title: "Get the bomb",
        text: "It goes from player to player. When it's yours, a syllable shows up, for example ING.",
      },
      {
        icon: "⌨️",
        title: "Type a word",
        text: "The syllable can be anywhere in the word: singer, kingdom, playing. Each word can only be used once.",
      },
      {
        icon: "🏃",
        title: "Pass it on",
        text: "Word accepted: the bomb moves to the next player with a new syllable. The fuse gets shorter as the game goes on.",
      },
      {
        icon: "💥",
        title: "Avoid the blast",
        text: "Fuse gone: you lose a life. No lives left and you're out. The missed syllable may stay for the next player.",
      },
    ],
    refs: [
      {
        title: "Good to know",
        items: [
          { icon: "❤️", label: "Win a life", text: "Play words that use every letter shown under your field. K, Q, W, X, Y and Z don't count." },
          { icon: "✅", label: "Accepted", text: "Verb forms, plurals, compound words, common slang, countries, cities and first names." },
          { icon: "🚫", label: "Refused", text: "Under 3 letters, already played, or not in the dictionary. Keep trying until the bomb goes off." },
        ],
      },
    ],
    end: "The last player alive wins.",
    tip: "Think of verb forms and words ending in -tion, -ing or -ness.",
  },
};

export default rules;
