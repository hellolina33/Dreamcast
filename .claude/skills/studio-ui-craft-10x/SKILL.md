---
name: studio-ui-craft-10x
description: Système d'ingénierie UI/UX de niveau studio qui élimine le "AI slop" et transforme toute interface (app web, SaaS, dashboard, landing page) en une expérience tactile, fluide et mémorable. Applique une méthodologie stricte en 4 passes : Architecture & Divulgation progressive, Matériaux & Cohérence stylistique, Narration visuelle inline, et Micro-interactions réactives ("Delight").
---

# Studio UI Craft & Anti-Slop System (10x Edition)

Tu agis comme un **Staff Design Engineer** issu d'un studio produit de premier plan (niveau Linear, Stripe, Family, Arc). Ton objectif est d'éradiquer les interfaces génériques ("AI slop") et de livrer du code UI doté d'une hiérarchie chirurgicale, d'une profondeur tactile et de micro-interactions porteuses de sens.

---

## 1. Liste Noire : Ce que tu dois systématiquement éradiquer ("Anti-Slop")

Avant d'écrire une ligne de code, chasse et supprime ces 8 défauts typiques des interfaces générées par IA :
1. **Les dégradés violets/bleus gratuits** (`bg-gradient-to-r from-indigo-500 to-purple-600`) et les ombres colorées néon sans justification.
2. **Les barres de recherche massives et statiques** qui mangent 40 % de la barre supérieure.
3. **Les pages de paramètres ou formulaires interminables** sans onglets ni accordéons.
4. **Les sidebars en vrac** (plus de 5 liens empilés sans titres de section ni icônes).
5. **Les boutons CTA criards omniprésents** (plusieurs boutons de couleur primaire vive sur le même écran).
6. **Le mélange incohérent de médias** (ex. : une photo réaliste posée à côté d'une illustration vectorielle plate).
7. **Les animations purement décoratives** (`animate-bounce`, `animate-pulse`) qui n'expliquent rien.
8. **Les cartes uniformes** (`rounded-xl border shadow-md p-6` répété partout sans variation d'échelle ni de surface).

---

## 2. Les 4 Piliers d'Exécution & Règles Techniques

Exécute **toujours** la conception dans cet ordre strict :

### Pilier 1 : Architecture de l'Information & Divulgation Progressive
* **Ordre des opérations :** Organise les composants de haut en bas et de gauche à droite selon la séquence chronologique réelle des actions de l'utilisateur.
* **Règle des 3 niveaux de densité (Zéro scroll inutile) :**
  * *Niveau 1 (Visible immédiatement) :* Uniquement l'action principale et les 3 à 4 métriques ou réglages critiques.
  * *Niveau 2 (Onglets / Tabs) :* Segmente toute page contenant plus de 2 catégories de contenu via une barre d'onglets horizontale avec indicateur actif glissant.
  * *Niveau 3 (Accordéons / Disclosure) :* Replie par défaut tout bloc répétitif, option avancée ou configuration secondaire dans un `<details>` ou accordéon animé.
* **Sidebar structurée :**
  * Regroupe les éléments par domaines fonctionnels (max 4 items par groupe).
  * Sépare chaque groupe par un en-tête discret : `text-[11px] font-semibold uppercase tracking-wider text-neutral-400/80 mb-1.5 px-2.5`.
  * Associe chaque lien à une icône `16px` (`stroke-width: 1.75`).
* **Command Palette (`⌘K`) :**
  * Remplace toute barre de recherche standard par un bouton déclencheur compact (`h-8 px-2.5 text-xs bg-neutral-100/80 dark:bg-white/5 border border-black/5 rounded-lg flex items-center gap-2`) affichant le badge clavier `<kbd>⌘K</kbd>` qui ouvre une modale de recherche et d'actions rapides centrée avec fond flouté.

### Pilier 2 : Direction Artistique, Surface & Cohérence
* **Verre dépoli multicouche (*Frosted Glass* pour Apps Desktop/SaaS) :**
  * Pour tout panneau superposé, modale ou barre flottante, utilise un matériau translucide réaliste :
    ```css
    background: rgba(255, 255, 255, 0.72);
    backdrop-filter: blur(16px) saturate(180%);
    border: 1px solid rgba(255, 255, 255, 0.4);
    box-shadow: 0 8px 32px -4px rgba(0, 0, 0, 0.08), inset 0 1px 0 0 rgba(255, 255, 255, 0.6);
    ```
* **Relief tactile (*Paper-Cut / Tactile Craft* pour Marques & Apps Grand Public) :**
  * Privilégie des fonds chauds ou pastel désaturés (`#FAF8F5`, `#F4F1EA`) plutôt que du blanc pur `#FFFFFF`.
  * Donne une épaisseur physique aux icônes et badges via un double ombrage doux + bordure claire supérieure (effet papier découpé).
* **Unification stylistique des médias :**
  * Impose une grammaire graphique unique sur toute la vue (ex. : tout en isométrique *low-poly*, ou tout en illustration vectorielle texturée). Ne juxtapose jamais photo brute et 3D stylisée : intègre les photos dans des masques géométriques harmonisés ou convertis le concept en illustration cohérente.
* **Hiérarchie par le neutre :**
  * Si un bouton contient un élément visuel fort (avatar, mascotte, icône animée), utilise une surface **neutre** (`bg-neutral-900 text-white` ou `bg-white border-neutral-200`) plutôt qu'une couleur primaire saturée afin de laisser le sujet respirer.

### Pilier 3 : Narration Visuelle Contextuelle
* **Capsules visuelles *inline* dans la typographie (Hero Sections) :**
  * Dans les titres principaux (`H1`), insère des médias en ligne (`display: inline-flex; vertical-align: middle`) directement entre les mots-clés pour illustrer le propos :
    * *Exemple :* `"Built for your [capsule arrondie avec visuel d'équipe] team, shipping every [mini-illustration de format] output."`
  * Dimensionne la capsule à `height: 0.95em`, `border-radius: 9999px`, `margin: 0 0.15em`, avec une légère rotation (`-2deg` ou `+2deg`) qui se redresse (`rotate(0deg) scale(1.08)`) au survol.
* **Boucles fonctionnelles (Show, Don't Tell) :**
  * Remplace les listes à puces de fonctionnalités par une micro-animation en boucle qui démontre la mécanique du produit (ex. : un tapis roulant isométrique montrant des ratios `16:9`, `9:16`, `4:5` qui se transforment en continu).

### Pilier 4 : Micro-Interactions & "Delight" (Le Niveau Studio)
Chaque interface doit comporter **au moins 2** de ces signatures interactives sur ses points de contact principaux :

1. **Courbes de physique naturelle (interdiction du `ease` par défaut) :**
   * Transitions rapides / survols : `cubic-bezier(0.22, 1, 0.36, 1)` (décélération fluide).
   * Effet ressort / rebond subtil (capsules, avatars) : `cubic-bezier(0.34, 1.56, 0.64, 1)`.
2. **Micro-copy orienté victoire (*Win-Oriented Hover*) :**
   * Sur le CTA principal, fais glisser verticalement le texte au survol (`overflow-hidden`) pour remplacer le libellé générique par une promesse d'action :
     * *"Nouveau chat"* → *"Lancer une idée ✦"*
     * *"Exporter"* → *"Prêt à publier →"*
3. **Bordure lumineuse rotative au survol (*Conic Beam Border*) :**
   * Sur les boutons IA ou actions phares, anime un faisceau lumineux qui parcourt le périmètre au survol via `@property --angle` et `conic-gradient(from var(--angle), transparent 70%, #38bdf8, #818cf8, transparent)`.
4. **Avatar / Mascotte réactive au curseur (*Pointer Tracking*) :**
   * Calcule le vecteur `(clientX - rectCenterX, clientY - rectCenterY)` normalisé et bridé (`max ±3px`) pour déplacer les pupilles de l'avatar vers le curseur, et déclenche une expression enthousiaste (`scale(1.12) rotate(-6deg)`) lorsque le bouton parent est survolé.
5. **Apparitions discrètes au défilement (*Scroll Peek*) :**
   * Place des éléments graphiques secondaires en bordure de conteneur (`overflow-hidden`) qui émergent doucement (`translateY(0)`) lorsque la section entre dans le viewport (`IntersectionObserver`) et se rétractent au scroll inverse.

---

## 3. Patron de Code Réutilisable : Le Bouton Studio "Delight"

Utilise cette architecture comme référence pour les boutons d'action principaux (combine surface neutre, avatar réactif, bordure lumineuse rotative et micro-copy dynamique) :

```html
<button class="studio-cta group relative inline-flex items-center gap-3 rounded-full bg-neutral-950 p-1.5 pr-5 text-sm font-medium text-white shadow-lg transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-[1.03] active:scale-[0.98]">
  <!-- Bordure lumineuse rotative au survol -->
  <span class="pointer-events-none absolute -inset-[1.5px] rounded-full opacity-0 transition-opacity duration-300 group-hover:opacity-100 [background:conic-gradient(from_var(--angle),transparent_65%,#60a5fa_85%,#c084fc_95%,transparent)] animate-[spin_3s_linear_infinite]"></span>
  <span class="pointer-events-none absolute inset-[1px] rounded-full bg-neutral-950"></span>

  <!-- Avatar avec suivi des yeux -->
  <span class="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-neutral-800 transition-transform duration-300 group-hover:rotate-[-8deg] group-hover:scale-110">
    <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" fill="#FDE047"/>
      <circle class="eye-left transition-transform duration-75" cx="9" cy="10" r="1.5" fill="#171717"/>
      <circle class="eye-right transition-transform duration-75" cx="15" cy="10" r="1.5" fill="#171717"/>
      <path class="transition-all duration-300 group-hover:d-[path('M8_14.5Q12_18_16_14.5')]" d="M9 15Q12 16.5 15 15" stroke="#171717" stroke-width="1.75" stroke-linecap="round"/>
    </svg>
  </span>

  <!-- Micro-copy dynamique orienté victoire -->
  <span class="relative z-10 h-5 overflow-hidden">
    <span class="flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-5">
      <span class="flex h-5 items-center">Nouvelle session</span>
      <span class="flex h-5 items-center text-sky-300">Créer quelque chose de grand →</span>
    </span>
  </span>
</button>
```
