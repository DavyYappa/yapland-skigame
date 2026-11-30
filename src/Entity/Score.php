<?php

namespace App\Entity;

use App\Repository\ScoreRepository;
use Doctrine\ORM\Mapping as ORM;

/**
 * One finished run on a game from /maak (its id from GameToken). The name is picked by the server from a fixed list,
 * so the scoreboard holds no personal data and needs no filter.
 */
#[ORM\Entity(repositoryClass: ScoreRepository::class)]
#[ORM\Table(name: 'app_scores')]
#[ORM\Index(columns: ['game', 'points'])]
class Score
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 12)]
    private string $game;

    #[ORM\Column(length: 60)]
    private string $playerName;

    #[ORM\Column]
    private int $points;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(string $game, string $playerName, int $points)
    {
        $this->game = $game;
        $this->playerName = $playerName;
        $this->points = $points;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getGame(): string
    {
        return $this->game;
    }

    public function getPlayerName(): string
    {
        return $this->playerName;
    }

    public function getPoints(): int
    {
        return $this->points;
    }

    public function getCreatedAt(): \DateTimeImmutable
    {
        return $this->createdAt;
    }
}
