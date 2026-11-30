<?php

namespace App\Entity;

use App\Repository\GameRepository;
use Doctrine\ORM\Mapping as ORM;

/**
 * A game made on /maak. Its look lives in the signed link (GameToken); this row only says who made it
 * and that it may play. Delete it and every link of that game gives a 404.
 */
#[ORM\Entity(repositoryClass: GameRepository::class)]
#[ORM\Table(name: 'app_games')]
class Game
{
    public const COMPANY_MAX = 120;
    public const MESSAGE_MAX = 140;

    #[ORM\Id]
    #[ORM\Column(length: 12)]
    private string $id;

    #[ORM\Column(length: self::COMPANY_MAX)]
    private string $company;

    /** The newest link, for the admin to look at; older links of the same game keep working */
    #[ORM\Column(type: 'text')]
    private string $token;

    /** @var array{logo: ?string, primaryColor: string, message: string} what the admin list shows without decoding */
    #[ORM\Column(type: 'json')]
    private array $summary;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    #[ORM\Column]
    private \DateTimeImmutable $updatedAt;

    public function __construct(string $id)
    {
        $this->id = $id;
        $this->createdAt = new \DateTimeImmutable();
    }

    /** @param array{logo: ?string, primaryColor: string, message: string} $game */
    public function update(string $company, string $token, array $game): void
    {
        $this->company = $company;
        $this->token = $token;
        $this->summary = ['logo' => $game['logo'], 'primaryColor' => $game['primaryColor'], 'message' => $game['message']];
        $this->updatedAt = new \DateTimeImmutable();
    }

    public function getId(): string
    {
        return $this->id;
    }

    public function getCompany(): string
    {
        return $this->company;
    }

    public function getToken(): string
    {
        return $this->token;
    }

    /** @return array{logo: ?string, primaryColor: string, message: string} */
    public function getSummary(): array
    {
        return $this->summary;
    }

    public function getCreatedAt(): \DateTimeImmutable
    {
        return $this->createdAt;
    }

    public function getUpdatedAt(): \DateTimeImmutable
    {
        return $this->updatedAt;
    }
}
