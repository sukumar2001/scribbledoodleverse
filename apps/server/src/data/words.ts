import type { GameLanguage, WordDifficulty } from '@doodleverse/shared';

type WordBank = Record<GameLanguage, Record<WordDifficulty, string[]>>;

export const WORD_BANK: WordBank = {
  en: {
    EASY: [
      'apple', 'banana', 'cat', 'dog', 'house', 'tree', 'sun', 'moon', 'star', 'car',
      'boat', 'fish', 'bird', 'hat', 'shoe', 'book', 'cup', 'ball', 'cake', 'pizza',
      'flower', 'cloud', 'rain', 'snow', 'chair', 'table', 'bed', 'door', 'key', 'clock',
      'smile', 'heart', 'glasses', 'guitar', 'camera', 'rocket', 'robot', 'ghost', 'crown', 'ice cream',
      'frog', 'duck', 'bear', 'lion', 'monkey', 'rabbit', 'butterfly', 'rainbow', 'mountain', 'beach',
    ],
    NORMAL: [
      'elephant', 'helicopter', 'watermelon', 'astronaut', 'lighthouse', 'volcano', 'skateboard',
      'pineapple', 'telescope', 'submarine', 'backpack', 'campfire', 'treehouse', 'waterfall',
      'sandcastle', 'windmill', 'microphone', 'headphones', 'typewriter', 'compass', 'treasure',
      'parachute', 'boomerang', 'cactus', 'flamingo', 'penguin', 'kangaroo', 'jellyfish',
      'octopus', 'hedgehog', 'dinosaur', 'unicorn', 'dragon', 'wizard', 'pirate', 'detective',
      'magician', 'firefighter', 'snowman', 'scarecrow', ' Ferris wheel', 'roller coaster',
      'hot air balloon', 'traffic light', 'alarm clock', 'shopping cart', 'frying pan',
      'bunk bed', 'fishing rod', 'magnifying glass',
    ].map((w) => w.trim()),
    HARD: [
      'photosynthesis', 'constellation', 'kaleidoscope', 'metamorphosis', 'silhouette',
      'claustrophobia', 'archipelago', 'time machine', 'black hole', 'aurora borealis',
      'solar eclipse', 'brainstorm', 'daydream', 'nightmare', 'camouflage', 'gravity',
      'reflection', 'echo', 'mirage', 'illusion', 'symphony', 'pendulum', 'labyrinth',
      'observatory', 'skyscraper', 'suspension bridge', 'archaeologist', 'chameleon',
      'platypus', 'origami', 'espresso', 'croissant', 'accordion', 'saxophone', 'trampoline',
      'electrician', 'submarine', 'hieroglyphics', 'sphinx', 'renaissance', 'avalanche',
      'whirlpool', 'geyser', 'bioluminescence', 'hypnosis', 'telepathy', 'deja vu',
    ],
  },
  es: {
    EASY: [
      'manzana', 'gato', 'perro', 'casa', 'arbol', 'sol', 'luna', 'estrella', 'coche', 'barco',
      'pez', 'pajaro', 'sombrero', 'zapato', 'libro', 'taza', 'pelota', 'pastel', 'pizza', 'flor',
      'nube', 'lluvia', 'silla', 'mesa', 'puerta', 'llave', 'reloj', 'corazon', 'guitarra', 'cohete',
    ],
    NORMAL: [
      'elefante', 'helicoptero', 'sandia', 'astronauta', 'faro', 'volcan', 'patineta', 'pina',
      'telescopio', 'submarino', 'mochila', 'fogata', 'cascada', 'molino', 'microfono', 'brujula',
      'tesoro', 'paracaidas', 'cactus', 'flamenco', 'pinguino', 'pulpo', 'dinosaurio', 'dragon',
      'pirata', 'mago', 'bombero', 'semaforo', 'globo', 'castillo',
    ],
    HARD: [
      'constelacion', 'caleidoscopio', 'metamorfosis', 'silueta', 'eclipse', 'espejismo',
      'laberinto', 'observatorio', 'rascacielos', 'camaleon', 'origami', 'acordeon',
      'saxofon', 'trampolin', 'avalancha', 'remolino', 'hipnosis', 'gravedad', 'ilusion', 'piramide',
    ],
  },
  fr: {
    EASY: [
      'pomme', 'chat', 'chien', 'maison', 'arbre', 'soleil', 'lune', 'etoile', 'voiture', 'bateau',
      'poisson', 'oiseau', 'chapeau', 'chaussure', 'livre', 'tasse', 'ballon', 'gateau', 'fleur', 'nuage',
      'pluie', 'chaise', 'table', 'porte', 'cle', 'horloge', 'coeur', 'guitare', 'fusee', 'robot',
    ],
    NORMAL: [
      'elephant', 'helicoptere', 'pasteque', 'astronaute', 'phare', 'volcan', 'planche', 'ananas',
      'telescope', 'sous marin', 'sac a dos', 'feu de camp', 'cascade', 'moulin', 'micro', 'boussole',
      'tresor', 'parachute', 'cactus', 'flamant', 'pingouin', 'pieuvre', 'dinosaure', 'dragon',
      'pirate', 'magicien', 'pompier', 'chateau', 'montagne', 'arc en ciel',
    ],
    HARD: [
      'constellation', 'kaleidoscope', 'metamorphose', 'silhouette', 'eclipse', 'mirage',
      'labyrinthe', 'observatoire', 'gratte ciel', 'cameleon', 'origami', 'accordeon',
      'saxophone', 'trampoline', 'avalanche', 'tourbillon', 'hypnose', 'gravite', 'illusion', 'pyramide',
    ],
  },
  de: {
    EASY: [
      'apfel', 'katze', 'hund', 'haus', 'baum', 'sonne', 'mond', 'stern', 'auto', 'boot',
      'fisch', 'vogel', 'hut', 'schuh', 'buch', 'tasse', 'ball', 'kuchen', 'blume', 'wolke',
      'regen', 'stuhl', 'tisch', 'tur', 'schlussel', 'uhr', 'herz', 'gitarre', 'rakete', 'roboter',
    ],
    NORMAL: [
      'elefant', 'hubschrauber', 'wassermelone', 'astronaut', 'leuchtturm', 'vulkan', 'skateboard', 'ananas',
      'teleskop', 'uboot', 'rucksack', 'lagerfeuer', 'wasserfall', 'windmuhle', 'mikrofon', 'kompass',
      'schatz', 'fallschirm', 'kaktus', 'flamingo', 'pinguin', 'oktopus', 'dinosaurier', 'drache',
      'pirat', 'zauberer', 'feuerwehr', 'schloss', 'berg', 'regenbogen',
    ],
    HARD: [
      'sternbild', 'kaleidoskop', 'metamorphose', 'silhouette', 'sonnenfinsternis', 'fata morgana',
      'labyrinth', 'sternwarte', 'wolkenkratzer', 'chamaleon', 'origami', 'akkordeon',
      'saxophon', 'trampolin', 'lawine', 'strudel', 'hypnose', 'schwerkraft', 'illusion', 'pyramide',
    ],
  },
};
