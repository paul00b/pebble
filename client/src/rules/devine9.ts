import type { LocalizedRules } from "./types";

const rules: LocalizedRules = {
  fr: {
    goal: "En équipe, trouvez à voix haute les 9 réponses de la carte, sans jamais dire le mot bombe.",
    steps: [
      { icon: "👥", title: "Formez deux équipes", text: "Une équipe devine, l'autre tient la carte. Les rôles s'inversent à chaque tour." },
      { icon: "📢", title: "Lisez le thème", text: "L'équipe qui tient la carte lit le thème à voix haute, puis lance le chrono. Elle seule voit les 9 réponses et la bombe." },
      { icon: "🗣️", title: "Criez vos réponses", text: "Tous les coéquipiers peuvent parler. Seules les 9 réponses de la carte comptent : pour les fruits, « Papaye » est juste mais ne rapporte rien si elle n'y est pas." },
      { icon: "☑️", title: "Cochez ce qui est dit", text: "L'équipe qui tient la carte touche chaque réponse entendue. Si la bombe est dite, elle touche la bombe et le chrono continue." },
      { icon: "🔎", title: "Corrigez puis passez", text: "À la fin du chrono, tout le monde voit la carte. L'équipe qui la tenait peut encore corriger un oubli." },
    ],
    refs: [
      {
        title: "Points",
        items: [
          { icon: "✅", label: "+1", text: "Par réponse de la carte trouvée. 9 au maximum." },
          { icon: "💣", label: "-5", text: "Si le mot bombe est dit. Une seule fois par tour." },
          { icon: "❌", label: "0", text: "Une réponse qui n'est pas sur la carte. Aucun risque, sauf la bombe." },
        ],
      },
    ],
    end: "Quand les deux équipes ont joué tous leurs thèmes, le plus gros score gagne. L'égalité est possible.",
    tip: "La bombe est une fausse bonne réponse, comme « Requin » pour les mammifères marins. En cas de doute, tais-toi.",
  },
  en: {
    goal: "As a team, shout out the 9 answers on the card without ever saying the bomb word.",
    steps: [
      { icon: "👥", title: "Make two teams", text: "One team guesses, the other holds the card. The roles swap every turn." },
      { icon: "📢", title: "Read the theme", text: "The team holding the card reads the theme aloud, then starts the timer. Only they can see the 9 answers and the bomb." },
      { icon: "🗣️", title: "Shout your answers", text: "Every teammate can talk. Only the 9 answers on the card count: for fruits, \"Papaya\" is correct but scores nothing if it isn't there." },
      { icon: "☑️", title: "Tick what is said", text: "The team holding the card taps each answer they hear. If the bomb is said, they tap the bomb and the timer keeps going." },
      { icon: "🔎", title: "Fix, then move on", text: "When time is up, everyone sees the card. The team that held it can still correct a missed answer." },
    ],
    refs: [
      {
        title: "Points",
        items: [
          { icon: "✅", label: "+1", text: "For each answer on the card you find. 9 at most." },
          { icon: "💣", label: "-5", text: "If the bomb word is said. Once per turn at most." },
          { icon: "❌", label: "0", text: "An answer that isn't on the card. No risk, except the bomb." },
        ],
      },
    ],
    end: "Once both teams have played all their themes, the highest score wins. A tie is possible.",
    tip: "The bomb is a tempting wrong answer, like \"Shark\" for marine mammals. When in doubt, stay quiet.",
  },
};

export default rules;
