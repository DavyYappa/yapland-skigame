<?php

namespace App\Entity;

/**
 * The look of one skier on a client's piste, made in the character creator on /maak.
 * Not a Doctrine entity: the skiers travel in the game's signed link (GameToken). The options are the only
 * values the game draws (drawSkier in assets/ski/slope.js); sanitize() keeps nothing else.
 */
final class Skier
{
    public const MAX = 6;
    public const NAME_MAX = 20;

    /** Per field: its tab and label in the creator, and its allowed colors or choices. The first one is the fallback. */
    public const OPTIONS = [
        'skin' => ['tab' => 'Gezicht', 'label' => 'Huidskleur', 'colors' => ['#FBE0CC', '#EBC3A3', '#D6A27A', '#B8804F', '#8A5636', '#5C3A22']],
        'mouth' => ['tab' => 'Gezicht', 'label' => 'Mond', 'choices' => ['lach' => 'Lach', 'grijns' => 'Grijns', 'oh' => 'Verbaasd']],
        'style' => ['tab' => 'Haar', 'label' => 'Kapsel', 'choices' => ['kort' => 'Kort', 'lang' => 'Lang', 'krullen' => 'Krullen', 'staart' => 'Paardenstaart', 'knot' => 'Knot', 'kaal' => 'Kaal']],
        'hair' => ['tab' => 'Haar', 'label' => 'Haarkleur', 'colors' => ['#2B2118', '#5A3A22', '#A0522D', '#C8552B', '#E0C27A', '#9A9A9A', '#E86FA0', '#2980B9']],
        'beard' => ['tab' => 'Haar', 'label' => 'Baard', 'choices' => ['geen' => 'Geen', 'snor' => 'Snor', 'kort' => 'Kort', 'vol' => 'Vol']],
        'jacket' => ['tab' => 'Kleding', 'label' => 'Skijas', 'colors' => ['#4A7BD0', '#C8202F', '#2F6444', '#E07A2E', '#7A4FB5', '#1D9A8A', '#F1C40F', '#2D3436']],
        'pants' => ['tab' => 'Kleding', 'label' => 'Skibroek', 'colors' => ['#2B2B2B', '#1F3A5F', '#6B2A2A', '#7F8C8D', '#F4F4F4']],
        'hat' => ['tab' => 'Extra', 'label' => 'Hoofddeksel', 'choices' => ['muts' => 'Muts', 'kerstmuts' => 'Kerstmuts', 'helm' => 'Helm', 'pet' => 'Pet', 'oorwarmers' => 'Oorwarmers', 'geen' => 'Niets']],
        'hatColor' => ['tab' => 'Extra', 'label' => 'Kleur', 'colors' => ['#C8202F', '#F4A6C0', '#2E8B57', '#1D408E', '#F1C40F', '#2B2B2B', '#FFFFFF']],
        'glasses' => ['tab' => 'Extra', 'label' => 'Bril', 'choices' => ['geen' => 'Geen', 'rond' => 'Bril', 'skibril' => 'Skibril']],
    ];

    /** What a new game starts with, so the piste is never empty unless the client wants it so. */
    public const DEFAULTS = [
        ['name' => '', 'skin' => '#FBE0CC', 'mouth' => 'lach', 'style' => 'lang', 'hair' => '#E0C27A', 'beard' => 'geen', 'jacket' => '#4A7BD0', 'pants' => '#2B2B2B', 'hat' => 'muts', 'hatColor' => '#F4A6C0', 'glasses' => 'geen'],
        ['name' => '', 'skin' => '#D6A27A', 'mouth' => 'grijns', 'style' => 'kort', 'hair' => '#5A3A22', 'beard' => 'vol', 'jacket' => '#2F6444', 'pants' => '#1F3A5F', 'hat' => 'kerstmuts', 'hatColor' => '#C8202F', 'glasses' => 'geen'],
        ['name' => '', 'skin' => '#8A5636', 'mouth' => 'lach', 'style' => 'krullen', 'hair' => '#2B2118', 'beard' => 'geen', 'jacket' => '#E07A2E', 'pants' => '#2B2B2B', 'hat' => 'oorwarmers', 'hatColor' => '#C8202F', 'glasses' => 'rond'],
        ['name' => '', 'skin' => '#EBC3A3', 'mouth' => 'oh', 'style' => 'staart', 'hair' => '#C8552B', 'beard' => 'geen', 'jacket' => '#1D9A8A', 'pants' => '#6B2A2A', 'hat' => 'helm', 'hatColor' => '#2B2B2B', 'glasses' => 'skibril'],
    ];

    /**
     * Whatever the browser sent, back to at most MAX skiers with only known values.
     *
     * @return list<array<string, string>>
     */
    public static function sanitize(mixed $skiers): array
    {
        if (!\is_array($skiers)) {
            return [];
        }

        $clean = [];
        foreach (\array_slice(array_values(array_filter($skiers, 'is_array')), 0, self::MAX) as $skier) {
            $name = \is_string($skier['name'] ?? null) ? $skier['name'] : '';
            $look = ['name' => mb_substr(trim(preg_replace('/\p{C}+/u', '', $name) ?? ''), 0, self::NAME_MAX)];
            foreach (self::OPTIONS as $key => $option) {
                $allowed = $option['colors'] ?? array_keys($option['choices']);
                $look[$key] = \in_array($skier[$key] ?? null, $allowed, true) ? $skier[$key] : $allowed[0];
            }
            $clean[] = $look;
        }

        return $clean;
    }
}
