import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "Trouve un mot par catégorie qui commence par la lettre tirée, si possible un mot que personne d'autre n'a.",
    steps: [
      { icon: "🔤", title: "Découvre la lettre", text: "Tout le monde a la même lettre et les mêmes catégories. La lettre change à chaque manche." },
      { icon: "✏️", title: "Remplis les cases", text: "Avec un M : Maroc, Marseille, Mouton... Les articles ne comptent pas, donc « Le Mans » marche aussi." },
      { icon: "✋", title: "Dis stop", text: "Le premier qui valide arrête tout le monde. Les mots déjà tapés par les autres sont gardés. Au tout début de la manche, le bouton peut rester bloqué quelques secondes." },
      { icon: "🧐", title: "Chasse les erreurs", text: "Les réponses s'affichent catégorie par catégorie. Une mauvaise première lettre est refusée d'office. Touche une réponse fausse pour la contester : si la majorité est d'accord, elle saute. Une réponse refusée se repêche de la même façon." },
      { icon: "🧮", title: "Compte les points", text: "Tout ce qui n'a pas été refusé rapporte des points. Puis on repart avec une nouvelle lettre." },
    ],
    refs: [
      {
        title: "Points par réponse",
        items: [
          { icon: "2️⃣", label: "2 points", text: "Personne d'autre ne l'a écrite." },
          { icon: "1️⃣", label: "1 point", text: "Quelqu'un d'autre a écrit la même." },
          { icon: "0️⃣", label: "0 point", text: "Case vide, mauvaise lettre ou réponse refusée par vote." },
        ],
      },
      {
        title: "Les temps",
        items: [
          { icon: "⏱️", label: "Écriture", text: "100 secondes. Un peu plus si l'hôte a choisi plus de 8 catégories." },
          { icon: "🗳️", label: "Vérification", text: "20 secondes par catégorie. Une catégorie vide pour tout le monde est sautée." },
        ],
      },
    ],
    end: "Après la dernière manche, le plus gros total gagne.",
    tip: "Évite la première idée qui te vient : les autres l'ont eue aussi.",
  },
  en: {
    goal: "Find one word per category that starts with the drawn letter, ideally one nobody else thought of.",
    steps: [
      { icon: "🔤", title: "See the letter", text: "Everyone gets the same letter and the same categories. The letter changes every round." },
      { icon: "✏️", title: "Fill the boxes", text: "With an M: Mexico, Madrid, Monkey... Articles don't count, so \"The Mask\" works too." },
      { icon: "✋", title: "Call stop", text: "The first to finish stops everyone. Words the others already typed are kept. At the very start of a round, the button may stay locked for a few seconds." },
      { icon: "🧐", title: "Hunt the mistakes", text: "Answers show up category by category. A wrong first letter is refused straight away. Tap a wrong answer to challenge it: if most players agree, it's out. A refused answer can be saved the same way." },
      { icon: "🧮", title: "Count the points", text: "Everything that still stands scores. Then a new letter comes up." },
    ],
    refs: [
      {
        title: "Points per answer",
        items: [
          { icon: "2️⃣", label: "2 points", text: "Nobody else wrote it." },
          { icon: "1️⃣", label: "1 point", text: "Someone else wrote the same." },
          { icon: "0️⃣", label: "0 points", text: "Empty box, wrong letter, or voted out." },
        ],
      },
      {
        title: "Timers",
        items: [
          { icon: "⏱️", label: "Writing", text: "100 seconds. A bit more if the host picked over 8 categories." },
          { icon: "🗳️", label: "Checking", text: "20 seconds per category. A category nobody filled is skipped." },
        ],
      },
    ],
    end: "After the last round, the highest total wins.",
    tip: "Skip the first idea that comes to mind: the others had it too.",
  },
};

export default rules;
