// Supplemental words merged into the Bomb Party dictionaries.
//
// The base lists (server/data) hold hundreds of thousands of words but still
// miss slang, brands and brand-new words. Add to these lists whenever a real
// word gets unfairly refused (the server log prints the refused ones, look for
// "📕"), then restart the server. No rebuild needed.
//
// Entries are separated by commas and folded by the dictionary (accents, hyphens
// and spaces don't matter), so write them in their normal spelling. Plurals and
// conjugations aren't generated: give each form you want accepted.

import type { Language } from "../../../shared/src/games.js";

const FR: string[] = [
  // Internet, téléphone, jeux vidéo
  `streamer, streamers, streams, stream, streameur, streameurs, streameuse, streameuses,
   TikTok, tiktokeur, tiktokeurs, tiktokeuse, tiktokeuses, Insta, Snap, Snapchat,
   snaps, WhatsApp, Spotify, Deezer, Twitch, Messenger, Telegram, Pinterest, Reddit,
   Vinted, Leboncoin, Blablacar, Doctolib, Waze, Skype, Teams, Gmail, googler, iPhone,
   iPhones, iPad, iPads, MacBook, AirPods, PlayStation, Xbox, Minecraft, Fortnite,
   Tetris, Zelda, Sonic, Pokémon, Pokémons, Pikachu, Tamagotchi, ChatGPT, chatbot,
   chatbots, deepfake, deepfakes, crypto, cryptos, NFT, story, stories, vlogueur,
   vlogueuse, follower, followers, unfollow, unfollower, swiper, swipe, stalker,
   stalke, stalkeur, stalkeuse, ghosting, scroll, hackeur, hackeurs, hackeuse, hack,
   hacks, beug, beugs, beuguer, beugué, noob, noobs, gaming, cheater, cheaté, lag,
   lags, laguer, lagger, spawn, respawn, speedrun, speedruns, loot, visio, visios,
   screenshot, screenshots, powerbank, autocorrect, binge-watching, spoilé, GIF, GIFs,
   mdr, ptdr, xptdr, osef, wesh, tkt, jpp, asap, omg, wtf, mailer, reset, rebooter,
   reboot, scanneur, scanneurs, startupper, scale-up, open-space, open-spaces,
   coworking, burn-outs, bore-out, brainstormer, deadline, deadlines, feedbacks,
   onboarding, afterwork, afterworks, networking, manageur, manageuse, pitcher,
   checker, check, checks, switcher, updater`,
  // Mots familiers et argot
  `ouai, ouaip, ouep, nan, yep, yeah, hey, okay, okey, oki, wouah, wow, woaw, whoa,
   houla, oulala, oula, olala, ohlala, ayoye, youhou, tchin, goodbye, oupsi, snif,
   aargh, pfff, psst, hop-là, tada, bip-bip, toc-toc, boum-boum, ding-dong, weshs,
   bolosse, bolosses, bouloss, teubé, teubés, relouder, vener, oufs, reum, reup, reuf,
   reufs, tarpé, tarpés, oinj, bédo, bédos, zonzon, sista, poto, potos, bro, bros,
   bogoss, beau gosse, beaux gosses, crush, crushs, cringe, wallah, miskine, miskina,
   hchouma, hchuma, starfoullah, starfallah, mashallah, hamdoulah, hamdoullah, zbeul,
   zbeule, khoya, sahbi, habibi, habiba, kiffeur, kiffeuse, kiff, kiffs, kiffance,
   s'enjailler, enjailler, enjaille, enjaillement, bouillave, bicrave, bicraver,
   poucave, poucaver, michto, michtos, michtonneuse, michtonner, chourrer, pillave,
   pillaver, rodave, bouffave, biff, masterclass, swag, stylax, flex, flexer, flexe,
   bling, chill, chiller, chillax, hypée, haters, fake, fakes, seum, seumard, seumer,
   bads, deg, dégoûtax, dégueus, sympatoche, choupinou, choupette, choupi, minouche,
   bibou, loute, branlo, branlos, glandu, glandus, trouduc, trouducs, trou du cul,
   trous du cul, ducon, dugland, duschnock, barje, barjes, bargeot, casse-bonbons,
   casse-bonbon, lèche-botte, fouille-merde, impec, impecc, nickel-chrome, sensas,
   calmos, tranquilou, tranquillos, tranquilos, peinardos, rapido, rapidos, directos,
   discretos, mollo-mollo, amigo, amigos, muchacho, muchachos, bueno, vamos, chica,
   chicas, bambino, bambinos, bella, signora, signor, signore, mamma, mamma mia,
   prego, grazie, buongiorno, niet, kaput, nein, danke, schnell, scheisse, salam,
   shalom, sayonara, konichiwa, konnichiwa, arigato, banzaï, kawaii, senpai, otaku,
   otakus, weeb, manhwa, manhwas, webtoon, webtoons, papounet, papouch, papounou,
   maminou, mamounette, mamoune, moman, beau-papa, restau, restaus, apérol, digeo,
   digeos, dej, p'tit-déj, aprèm, aprems, anniv, annivs, dispo, indispo, exam, exams,
   exo, exos, cantoche, agrég, télécom, élec, ortho, orthos, ostéo, ostéos, chiro,
   chiros, neuro, cardio, physio, vétos, ambu, trachéo, scato, sado, hystéro, dealeur,
   dealeurs, dealeuse, dealeuses, emo, emos, métalleux, sans-abris, sans-dents,
   wokisme, woke, wokes, boomeur, boomeuse, mansplaining, manspreading, charo, charos,
   gigachad, skibidi, rizz, quoicoubeh, feur, boudu, tabarnak, câlisse, aprème,
   arrière-salle, blaze, boutanche, café-tabac, certif, deux-chevaux, fifi, flip,
   gnagnagna, hippo, kid, kids, kipa, kipas, louf, masaï, médecin-chef, mi-hauteur,
   mister, mirette, nu-tête, demi-sourire, demi-verre, schpile, surgé, varenne,
   zézette, svp, stp, rdv, lol`,
  // Manger et boire
  `Nutella, Oreo, Oreos, Kinder, Pepsi, Coca-Cola, Fanta, Orangina, Sprite, Schweppes,
   Perrier, Badoit, Ice Tea, Red Bull, McDo, McDonald's, Burger King, KFC, wrap,
   wraps, nacho, nachos, hummus, halloumi, mozza, panna cotta, linguine, bruschetta,
   ramen, ramens, udon, tempura, mochi, mochis, onigiri, edamame, bibimbap, kimchi, bo
   bun, bobuns, pho, banh mi, pad thaï, tikka, biryani, dim sum, dim sums, poke bowl,
   bubble tea, macchiato, frappuccino, daiquiri, piña colada, whiskey, whiskeys,
   whisky-coca, rhum-coca, gin tonic, tonic, limoncello, prosecco, jägermeister,
   jäger, granola, carrot cake, chamallow, chamallows, M&M's, Carambar, Haribo, Twix,
   Snickers, Bounty, Kit Kat, Toblerone, veggie, veggies, foodtruck, food trucks, Uber
   Eats, Deliveroo, popcorns`,
  // Objets, marques, quotidien
  `hoodie, hoodies, crop top, sneaker, sneakers, Reebok, Lacoste, Gucci, Rolex, Legos,
   Playmobil, Playmobils, Barbie, Barbies, Monopoly, Uno, Cluedo, Jenga, Ubers, Pixar,
   Marvel, Batman, Spider-Man, Hulk, Shrek, Mickey, Minnie, Simba, Bambi, Dumbo, Nemo,
   Astérix, Obélix, Idéfix, Milou, Gandalf, Frodon, Voldemort, Dumbledore, Poudlard,
   moldu, moldus, quidditch, Jedi, Jedis, Yoda, Vador, Skywalker, Godzilla, King Kong,
   Naruto, Sangoku, Pierrafeu, Black Friday, Thermomix, Dyson, Stabilo,
   lave-vaisselles, porte-clé, porte-clef, sopalin, papier toilette, papier peint,
   papier cadeau, appareil photo, pot de fleurs, sèche-cheveu, lampe torche, sac à
   dos, sacs à dos, sac à main, sacs à main, sac de couchage, brosse à dents, brosses
   à dents, fer à repasser, machine à laver, salle de bain, salle de bains, salles de
   bain, salle à manger, chambre à coucher, SNCF, RATP, CDI, CDD, RTT, RSA, CAF, BTS,
   etcetera`,
  // Expressions figées
  `parce que, est-ce que, qu'est-ce que, s'il te plaît, s'il vous plaît, tout à fait,
   tout à coup, tout à l'heure, tout le monde, n'importe quoi, n'importe qui,
   n'importe où, n'importe comment, au revoir, bien sûr, bon appétit, à bientôt,
   d'accord, quand même, par exemple, tant pis, tant mieux, petit copain, petite
   copine, petits copains, petites copines, petit ami, petite amie, petits amis,
   petites amies, âme soeur, âmes soeurs, coup de foudre, coup de soleil, coup d'oeil,
   coup de main, coup de fil, pomme de terre, pommes de terre, clin d'oeil, clins
   d'oeil, jeu de mots, jeux de mots, jeu vidéo, jeux vidéo, jeu de société, jeux de
   société, bande dessinée, bandes dessinées, dessin animé, dessins animés, mot de
   passe, mots de passe, mots croisés, chemin de fer, chemins de fer, tremblement de
   terre, arc de triomphe, tour eiffel, coucher de soleil, lever de soleil, barbe à
   papa, fruits de mer, crème brûlée, crème fraîche, pain au chocolat, pains au
   chocolat, chausson aux pommes, foie gras, steak haché, poisson rouge, poissons
   rouges, ver de terre, vers de terre, fausse-couche, huis clos, bouc émissaire,
   alter ego, faux pas, premier ministre, vaisseau-mère, demi-million, demi-milliard,
   demi-seconde, super-pouvoir, super-pouvoirs, super-méchant, super-méchants, Père
   Noël, Mère Noël, Blanche-Neige, Mardi gras, Vendredi saint, casse-noisette, yin
   yang, cul sec, porte-avion, soutien-gorges, copié-collé, passif-agressif,
   passive-agressive, donnant-donnant, nouveaux-nés, pare-choc, pare-balle,
   lance-pierre, lance-flamme, mini-short, ex aequo`,
  // Pays, villes, prénoms
  `Costa Rica, Côte d'Ivoire, Corée du Nord, Corée du Sud, Afrique du Sud, Arabie
   saoudite, Sri Lanka, Sierra Leone, Eswatini, Burkina Faso, Porto Rico, El Salvador,
   République tchèque, Émirats arabes unis, Timor oriental, Polynésie française, New
   York, Los Angeles, San Francisco, San Diego, Las Vegas, La Havane, Buenos Aires,
   Rio de Janeiro, São Paulo, Le Caire, La Mecque, Le Cap, Kuala Lumpur, Abou Dabi, La
   Haye, New Delhi, La Nouvelle-Orléans, Le Havre, Le Mans, La Rochelle, La Réunion,
   La Roche-sur-Yon, Le Creusot, Le Puy-en-Velay, Les Sables-d'Olonne, Le Touquet, La
   Baule, La Ciotat, Pays de la Loire, Hauts-de-France, Grand Est, Côte d'Azur,
   Mykonos, Phuket, Punta Cana, Jordy, Zidane, Mbappé, Ronaldo, Messi, Nadal, Beyoncé,
   Rihanna, Madonna, Shakira, Elvis, Beatles, Johnny Hallyday, Stromae, Aya Nakamura,
   Orelsan, Booba, Jul, Matrix, Star Wars, Harry Potter, One Piece, Dragon Ball`,
  // Formes et mots divers oubliés
  `réouvrir, réouvre, réouvert, réouverte, réouvertes, réouverts, serpillère,
   serpillères, nurserie, tachycarde, vérif, vérifs, scénar, scénars, parapsychologue,
   parapsychologues, claustrophobique, automutiler, dépisteur, reconnection,
   déconnection, quizz, hula-hoop, paddle, paddles, padel, crossfit, burpee, burpees,
   spinning, spin-off, spin-offs, making-of, flashbacks, showrunner, escape game,
   escape games, laser game, blind test, blind tests, beer pong, airsoft, dancefloor,
   warm-up, line-up, beatmaker, beatmakers, beatbox, autotune, reggaeton, zumba,
   tattoo, make-up, non-binaire, non-binaires, LGBT, LGBTQ, babyphone, doula,
   éco-anxiété, zéro déchet, upcycling, fangirl, fanfic, flashmob, gilet jaune, gilets
   jaunes, incel, incels`,
  // Divers
  `cyber, datacenter, ping, pong, crushes, team`,
];

const EN: string[] = [
  // Internet, phones, video games
  `livestream, livestreams, livestreaming, livestreamer, TikTok, TikToks, tiktoker,
   tiktokers, Insta, instagrammer, instagrammable, Snapchat, WhatsApp, Spotify,
   YouTuber, YouTubers, Pinterest, Reddit, redditor, Airbnb, Gmail, iPhones, iPads,
   MacBook, AirPods, Xbox, Minecraft, Fortnite, Roblox, Pikachu, ChatGPT, NFT, NFTs,
   unfollow, unfollowed, unfollowing, subtweet, doomscrolling, doomscroll, catfishing,
   catfished, speedrun, speedruns, speedrunner, respawn, respawned, laggy, lol, lmao,
   rofl, omg, wtf, brb, idk, tbh, imo, fomo, yolo, sms, gifs, dvd, hackathon,
   hackathons, coworking`,
  // Slang and interjections
  `woah, whoo, wohoo, eww, ewww, uhh, hmmm, hmph, mmm, oooh, ahhh, aww, awww, grr, grrr,
   shhh, alrighty, allright, coulda, woulda, shoulda, oughta, whatcha, meself, goin',
   doin', talkin', nothin', somethin', freakin', frickin', friggin', darlin', hangry,
   chillax, bestie, besties, bromance, bromances, bruh, dawg, cringey, cringy, rizz,
   simping, incel, incels, yeet, yeeted, dumbass, dumbasses, goddamnit, situationship,
   situationships, mansplain, mansplaining, mansplained, manspreading, adulting,
   vibing, janky, selfcare, genderfluid, bae, whassup, hola, gracias, merci,
   konnichiwa, arigato, senpai, kawaii, waifu`,
  // Food and drink
  `Nutella, Coca-Cola, Fanta, Red Bull, McDonald's, Twix, Pringles, Nando's, mochi,
   mochis, matcha, bibimbap, bulgogi, banh mi, bao, dim sum, bubble tea, frappuccino,
   frappuccinos, limoncello, cronut, cronuts, pescatarian, pescatarians, food truck,
   food trucks, avocado toast, tater tots, peanut butter, ice cream, ice creams,
   french fries, orange juice, kombucha, burrata`,
  // Things, brands, pop culture
  `t-shirt, t-shirts, tee-shirt, tee-shirts, onesie, onesies, yoga pants, Legos, Jenga,
   Uber, Ubers, Lyft, Pixar, Hermione, Skywalker, King Kong, Naruto, Black Friday,
   Beyonce, Rihanna, Shakira, Star Wars, Harry Potter, cosplayer, cosplayers,
   cosplaying, fanfiction, k-pop, e-bike, e-scooter, crossfit, zumba, airfryer,
   roomba, escape room, covid, antivax, antivaxxer, antivaxxers, solar panel, wind
   turbine`,
  // Places and names
  `United States, United Kingdom, New Zealand, South Africa, North Korea, South Korea,
   Costa Rica, Sri Lanka, Saudi Arabia, Sierra Leone, Ivory Coast, Puerto Rico, El
   Salvador, Burkina Faso, Hong Kong, Czech Republic, Eswatini, New York, Los Angeles,
   San Francisco, San Diego, Las Vegas, New Orleans, New Jersey, New Mexico, North
   Carolina, South Carolina, North Dakota, South Dakota, West Virginia, Rhode Island,
   New Hampshire, Rio de Janeiro, Sao Paulo, Buenos Aires, Mexico City, Tel Aviv,
   Kuala Lumpur, Abu Dhabi, New Delhi, St Petersburg, Mount Everest, Heathrow, Santa
   Claus`,
];

const EXTRA: Record<Language, string[]> = { fr: FR, en: EN };

/** Supplemental raw words for a language. */
export function extraWords(language: Language): string[] {
  return EXTRA[language].flatMap((group) => group.split(",")).map((word) => word.trim());
}
