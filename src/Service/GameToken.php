<?php

namespace App\Service;

use App\Entity\Skier;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\String\ByteString;

/**
 * A whole game in its URL: the settings, compressed and signed with the app secret.
 * We store nothing per game except its scores, keyed by the random id inside the token.
 * Editing keeps the id, so the scoreboard survives a new link.
 */
final class GameToken
{
    public const PATTERN = '[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{22}';

    public function __construct(#[Autowire('%kernel.secret%')] private readonly string $secret)
    {
    }

    /** @param array{id?: ?string, logo: ?string, primaryColor: string, secondaryColor: string, accentColor: string, message: string, skiers: list<array<string, string>>} $game */
    public function encode(array $game): string
    {
        $data = [
            'i' => ($game['id'] ?? null) ?: ByteString::fromRandom(12, 'abcdefghijkmnpqrstuvwxyz23456789')->toString(),
            'l' => $game['logo'] ?: null,
            'c' => [$game['primaryColor'], $game['secondaryColor'], $game['accentColor']],
            'm' => $game['message'],
            's' => $game['skiers'],
        ];
        $body = self::b64(gzdeflate(json_encode($data, \JSON_THROW_ON_ERROR | \JSON_UNESCAPED_UNICODE | \JSON_UNESCAPED_SLASHES), 9));

        return $body.'.'.$this->sign($body);
    }

    /** @return array{id: string, logo: ?string, primaryColor: string, secondaryColor: string, accentColor: string, message: string, skiers: list<array<string, string>>}|null null when tampered or broken */
    public function decode(string $token): ?array
    {
        [$body, $signature] = explode('.', $token, 2) + [1 => ''];
        if (!hash_equals($this->sign($body), $signature)) {
            return null;
        }
        $json = @gzinflate(base64_decode(strtr($body, '-_', '+/'), true) ?: '', 16384);
        $data = \is_string($json) ? json_decode($json, true) : null;
        if (!\is_array($data) || !\is_string($data['i'] ?? null) || !\is_array($data['c'] ?? null) || 3 !== \count($data['c'])) {
            return null;
        }

        return [
            'id' => $data['i'],
            'logo' => \is_string($data['l'] ?? null) ? $data['l'] : null,
            'primaryColor' => (string) $data['c'][0],
            'secondaryColor' => (string) $data['c'][1],
            'accentColor' => (string) $data['c'][2],
            'message' => (string) ($data['m'] ?? ''),
            'skiers' => Skier::sanitize($data['s'] ?? []),
        ];
    }

    /** Black or white, whichever reads best on a #RRGGBB color (WCAG relative luminance). Same rule as assets/claim.js. */
    public static function textOn(string $hex): string
    {
        $channel = static function (string $c): float {
            $c = hexdec($c) / 255;

            return $c <= 0.03928 ? $c / 12.92 : (($c + 0.055) / 1.055) ** 2.4;
        };
        [$r, $g, $b] = str_split(ltrim($hex, '#'), 2);

        return 0.2126 * $channel($r) + 0.7152 * $channel($g) + 0.0722 * $channel($b) > 0.179 ? '#111111' : '#FFFFFF';
    }

    /**
     * Proof that a visitor loaded this game, in place of a session: the game sits in an iframe on the
     * client's site, where browsers drop our cookies. Carries the player name and the load time.
     */
    public function ticket(string $gameId, string $name, int $loadedAt): string
    {
        $body = self::b64($name).'.'.$loadedAt;

        return $body.'.'.self::b64(substr(hash_hmac('sha256', 'ticket|'.$gameId.'|'.$body, $this->secret, true), 0, 16));
    }

    /** @return array{name: string, loadedAt: int}|null null when forged or for another game */
    public function readTicket(string $gameId, mixed $ticket): ?array
    {
        if (!\is_string($ticket) || 3 !== \count($parts = explode('.', $ticket)) || !ctype_digit($parts[1])) {
            return null;
        }
        $name = base64_decode(strtr($parts[0], '-_', '+/'), true);
        if (!\is_string($name) || !hash_equals($this->ticket($gameId, $name, (int) $parts[1]), $ticket)) {
            return null;
        }

        return ['name' => $name, 'loadedAt' => (int) $parts[1]];
    }

    private function sign(string $body): string
    {
        return self::b64(substr(hash_hmac('sha256', 'game|'.$body, $this->secret, true), 0, 16));
    }

    private static function b64(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }
}
