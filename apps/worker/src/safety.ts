import type { Story, Style } from '@dreamjar/shared';

/**
 * Second line of defence after the LLM's softening instructions.
 * Image models are the risky part, so scene prompts get a word-level rewrite:
 * dark/adult words are swapped for cute equivalents, unknown hard terms are dropped.
 */
const CUTE_SWAPS: [RegExp, string][] = [
  [/\b(blood(y|ied)?|gore|guts|wounds?|bleeding)\b/gi, 'glitter'],
  [/\b(corpses?|dead bod(y|ies)|skeletons?|skulls?)\b/gi, 'sleepy teddy bears'],
  [/\b(kill(s|ed|ing)?|murder(s|ed|ing)?|stab(s|bed|bing)?|shoot(s|ing)?|shot)\b/gi, 'boop'],
  [/\b(dead|dying|death|die[sd]?)\b/gi, 'sleepy'],
  [/\b(guns|rifles|pistols|weapons|knives|swords|bombs|grenades)\b/gi, 'bubble wands'],
  [/\b(gun|rifle|pistol|weapon|knife|sword|bomb|grenade)\b/gi, 'bubble wand'],
  [/\b(monsters|demons|devils)\b/gi, 'fluffy shy creatures'],
  [/\b(monster|demon|devil)\b/gi, 'fluffy shy creature'],
  [/\b(zombies|ghouls)\b/gi, 'sleepy pajama friends'],
  [/\b(zombie|ghoul)\b/gi, 'sleepy pajama friend'],
  [/\b(ghosts)\b/gi, 'friendly little ghosts'],
  [/\b(ghost)\b/gi, 'friendly little ghost'],
  [/\b(fire|flames?|burning|explosions?|explod(e|ed|ing))\b/gi, 'warm glowing lights'],
  [/\b(crash(es|ed|ing)?)\b/gi, 'bouncy tumble'],
  [/\b(screams?|screaming|terrified|horror|horrifying)\b/gi, 'surprised'],
  [/\b(spiders)\b/gi, 'fuzzy round bugs'],
  [/\b(spider)\b/gi, 'fuzzy round bug'],
  [/\b(drown(s|ed|ing)?)\b/gi, 'floating'],
  [/\b(drunk|drugs?|cigarettes?|beer|alcohol)\b/gi, 'lemonade'],
];

/** Grown-up styles keep the mood but never show graphic harm. */
const GROWN_SWAPS: [RegExp, string][] = [
  [/\b(blood(y|ied)?|gore|guts|wounds?|bleeding)\b/gi, 'shadows'],
  [/\b(corpses?|dead bod(y|ies))\b/gi, 'still silhouettes'],
  [/\b(kill(s|ed|ing)?|murder(s|ed|ing)?|stab(s|bed|bing)?|shoot(s|ing)?|shot)\b/gi, 'chase'],
  [/\b(guns|rifles|pistols|weapons|knives|swords|bombs|grenades)\b/gi, 'flashlights'],
  [/\b(gun|rifle|pistol|weapon|knife|sword|bomb|grenade)\b/gi, 'flashlight'],
  [/\b(drown(s|ed|ing)?)\b/gi, 'sinking slowly'],
  [/\b(drugs?|cigarettes?)\b/gi, 'glowing lights'],
];

// Terms with no safe equivalent: remove the whole sentence containing them.
const DROP = /\b(naked|nude|nudity|sex(ual|y)?|kiss(es|ing)?|lingerie|underwear|breasts?|suicide|self[- ]harm|torture|abuse)\b/i;

export function softenPrompt(prompt: string, style: Style = 'storybook'): string {
  let out = prompt
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !DROP.test(sentence))
    .join(' ');
  for (const [re, safe] of style === 'storybook' ? CUTE_SWAPS : GROWN_SWAPS) out = out.replace(re, safe);
  out = out.trim();
  return out || (style === 'storybook' ? 'a cozy dreamy night scene with soft clouds, stars and a smiling moon' : 'a quiet moonlit landscape under drifting clouds and stars');
}

export function softenStory(story: Story, style: Style = 'storybook'): Story {
  return {
    title: story.title,
    pages: story.pages.map((p) => ({
      // Page text is shown to the user (their own dream) - only drop adult terms there.
      text: DROP.test(p.text) ? p.text.split(/(?<=[.!?])\s+/).filter((s) => !DROP.test(s)).join(' ') || '…and the dream drifted on.' : p.text,
      scene_prompt: softenPrompt(p.scene_prompt, style),
    })),
  };
}
